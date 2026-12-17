import { PLAYHEAD_FROM_EDGE } from "../lib/playfieldGeometry";
import { EditorComments, type EditorCommentsHandle } from "./editor/EditorComments";
import { CommentIcon } from "./ui/StartIcons";
import { accentColour } from "../lib/theme";
import { playUiSound } from "../lib/uiSounds";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  SNAP_OPTIONS,
  MAX_SCROLL_SPEED,
  MIN_SCROLL_SPEED,
  uid,
  HITSOUND_WHISTLE,
  HITSOUND_FINISH,
  HITSOUND_CLAP,
  SAMPLE_SET_NAMES,
  type ManiaNote,
} from "../types";
import {
  activeTimingAt,
  beatLength,
  gridLinesInRange,
  kiaiAt,
  noteSnapColour,
  noteSnapDivisor,
  snapIntervalAt,
  snapTime,
  stepToSnap,
} from "../lib/timing";
import { createWheelStepper, isNotchedWheel, wheelInput } from "../lib/wheelSteps";
import { timelineZoomFromWheel } from "../lib/altWheel";
import { buildSvMap, svPositionAt, svTimeAt } from "../lib/sv";
import { firstNoteFrom, notesByTime } from "../lib/notesMemo";
import { publishEditorViewport } from "../lib/editorViewport";
import { notesToPattern } from "../lib/patterns";
import {
  NOTE_CLIP_DRAG_TYPE,
  positionPatternForDrop,
  prepareNotePaste,
} from "../lib/editorClipboard";
import {
  formatOsuClock,
  formatOsuTimestamp,
  notesAtOsuTimestamp,
  parseOsuTimestamp,
  type OsuTimestamp,
} from "../lib/osuTimestamp";
import { catchPastedText } from "../lib/pasteText";
import {
  activeClip,
  clearClipboard,
  getClipboard,
  pushClip,
  selectClip,
  useClipboard,
} from "../lib/clipboardStore";
import { defaultLaneColour } from "../lib/laneColours";
import {
  consumeLocalSeekSignal,
  type AudioSeekRequest,
  type AudioSeekTransition,
} from "../lib/audioSeek";
import { computeWaveformOverlay } from "../lib/waveform";
import {
  hasNoteCollisions,
  placementFor,
  withoutNoteCollisions,
} from "../lib/noteCollision";
import { laneSwapFor } from "../lib/laneSwap";
import {
  loadPlacementTool,
  savePlacementTool,
  type PlacementTool,
} from "../lib/placementTool";
import { NoteInspector } from "./NoteInspector";
import { EditorPanel } from "./mobile/EditorPanel";
import { Button, Toggle, Field } from "./ui/Controls";
import { Modal } from "./ui/Modal";
import {
  mirrorColumns,
  reverseTime,
  scaleTime,
  shuffleColumns,
} from "../lib/noteTools";
import { Menu } from "./ui/Menu";
import { SnapBadge } from "./ui/SnapBadge";
import { RollingInText } from "./ui/RollingNumber";
import { ToggleCircleIcon } from "./ui/Icons";
import { DifficultyClipLabel } from "./ui/DifficultyClipLabel";
import { t } from "../lib/i18n/core";
import { FONT_STACK as CANVAS_FONT_STACK } from "../lib/fontStack";
import {
  reduceMotion,
  renderScale,
  usePerformanceMode,
} from "../lib/performanceMode";
import { parallaxScale } from "../lib/interfaceFeel";
import { PatternImageModal } from "./menus/PatternImageModal";
import type { renderPatternCard } from "../lib/shareCard";
import {
  drawCover,
  drawHitsoundLetters,
  drawReceptorGlow,
  drawTailHandle,
  drawTailTimeLabel,
  hitsoundOf,
  LANE_FLASH_MS,
  laneFlashStrength,
  normalizeRect,
  NOTE_HEIGHT,
  rectIntersects,
  roundRect,
} from "./editor/canvasDraw";
import type { CanvasRect } from "./editor/canvasDraw";
import { ManiaSkinRenderer } from "../lib/skin/maniaRenderer";
import { ManiaSkinHud } from "../lib/skin/maniaHud";
import {
  columnAt,
  laneStageLayout,
  nearestColumn,
  osuScrollPxPerMs,
  osuStageLayout,
  type ManiaStageLayout,
} from "../lib/skin/layout";
import { ClipThumb } from "./editor/ClipPreview";
import {
  drawPlayfieldBounds,
  drawSnapGrid,
  drawTimingMarkers,
  type PlayfieldFrame,
} from "./editor/playfieldLayers";
import { useEditorKeys } from "./editor/useEditorKeys";
import { HitsoundAddBtn, SelectionActionButton } from "./editor/EditorButtons";
import type {
  Clip,
  ClipDropPreview,
  DragState,
  InteractionMode,
  ManiaEditorProps,
  MoveDragState,
  PendingLaneSwap,
  SelectionDragState,
} from "./editor/editorTypes";

const TOOL_LABELS = {
  note: { label: "editor.noteMode", title: "editor.noteModeTitle" },
  hold: { label: "editor.holdMode", title: "editor.holdModeTitle" },
  select: { label: "editor.selectMode", title: "editor.selectModeTitle" },
} as const;

const MANIA_MAX_TIME_RANGE = 11485;
const PLAYHEAD_FROM_BOTTOM = PLAYHEAD_FROM_EDGE;
const SELECT_AUTOSCROLL_TOP_ZONE = 64;
const SELECT_EDGE_INSET = 12;
/** How far from a long note's tail a press still grabs it for resizing. */
const LN_TAIL_GRAB_PX = 8;
const SELECT_AUTOSCROLL_MIN_PX_PER_SEC = 280;
const SELECT_AUTOSCROLL_MAX_PX_PER_SEC = 900;
const RECEPTOR_HIT_WINDOW = 90;
const NOTE_FALLTHROUGH_FADE_MS = 240;

const BACKGROUND_FADE_DELAY_MS = 700;
const BACKGROUND_FADE_MS = 500;
const SCROLL_SPEED_EASE = 11;
/** Fewest trackpad pixels per snap, so a fine snap zoomed out isn't a blur. */
const MIN_TRACKPAD_SNAP_PX = 10;
/** Most snaps one wheel event can move, against a runaway delta. */
const MAX_WHEEL_SNAPS = 64;
/** Trackpad pixels per snap divisor with Ctrl or Cmd held. */
const SNAP_WHEEL_STEP_PX = 60;
/** Pinch distance per timeline zoom level. */
const PINCH_STEP_PX = 8;
const PARALLAX_PX = 10;
const PARALLAX_EASE = 7;

/**
 * Times a note may occupy: inside the audio file, and inside the trim when the
 * difficulty has one. Notes already outside it (a trim set after mapping) are
 * left alone; this only stops new ones being put there.
 */
function playableBounds(props: ManiaEditorProps): { lo: number; hi: number } {
  const songEnd = props.songEndMs ?? 0;
  let hi = songEnd > 0 ? songEnd : Infinity;
  if (props.trimEndMs !== undefined) hi = Math.min(hi, props.trimEndMs);
  return { lo: Math.max(0, props.trimStartMs ?? 0), hi };
}

/** A transparent 1×1 picture handed to setDragImage in place of the ghost.
 *  Made at load so it has decoded by the first drag. */
const EMPTY_DRAG_IMAGE =
  typeof Image === "undefined"
    ? null
    : Object.assign(new Image(1, 1), {
        src: "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7",
      });

// The editor remounts for every difficulty; the last background it drew
// survives that so an unchanged picture neither blinks nor fades.
let shownBackground: { key: string; img: HTMLImageElement } | null = null;

export function ManiaEditor(props: ManiaEditorProps) {
  const [mobilePanel, setMobilePanel] = useState<"selection" | "clipboard" | "hitsounds" | "view" | null>(null);
  const [interactionMode, setInteractionMode] = useState<InteractionMode>(loadPlacementTool);
  const interactionModeRef = useRef<InteractionMode>(interactionMode);
  interactionModeRef.current = interactionMode;
  // Note or Hold, whichever was picked last, so Q comes back to it.
  const placementToolRef = useRef<PlacementTool>(
    interactionMode === "select" ? "hold" : interactionMode,
  );
  useEffect(() => {
    if (interactionMode === "select" || placementToolRef.current === interactionMode) return;
    placementToolRef.current = interactionMode;
    savePlacementTool(interactionMode);
  }, [interactionMode]);
  const [shiftActive, setShiftActive] = useState(false);
  // Over a long note's tail, or dragging one: the cursor shows it resizes.
  const [tailHover, setTailHover] = useState(false);
  // The long note whose end handle is under the pointer, so it can be drawn.
  const hoverTailIdRef = useRef<string | null>(null);
  const [receptorsOn, setReceptorsOn] = useState(true);
  const receptorsOnRef = useRef(true);
  receptorsOnRef.current = receptorsOn;
  const [hitsoundMode, setHitsoundMode] = useState(false);
  const hitsoundModeRef = useRef(false);
  hitsoundModeRef.current = hitsoundMode;
  // Keep the hitsound bar mounted through its slide-down exit.
  const [hitsoundBarMounted, setHitsoundBarMounted] = useState(false);
  const [hitsoundBarClosing, setHitsoundBarClosing] = useState(false);
  const [selectionCount, setSelectionCount] = useState(0);
  // Selection lives in a ref; this re-renders what reads it even when a new
  // selection happens to be the same size as the last one.
  const [, setSelectionVersion] = useState(0);
  // One clipboard for the whole app, so a copy survives switching difficulty
  // or project.
  const clipboardState = useClipboard();
  const clipboard = activeClip(clipboardState);
  const history = clipboardState.entries;
  const [clipboardStatus, setClipboardStatus] = useState("");

  useEffect(() => {
    if (!clipboardStatus) return;
    const timer = window.setTimeout(() => setClipboardStatus(""), 6000);
    return () => window.clearTimeout(timer);
  }, [clipboardStatus]);

  useEffect(() => {
    if (hitsoundMode) {
      setHitsoundBarMounted(true);
      setHitsoundBarClosing(false);
      return;
    }
    if (!hitsoundBarMounted) return;
    setHitsoundBarClosing(true);
    const id = window.setTimeout(() => {
      setHitsoundBarMounted(false);
      setHitsoundBarClosing(false);
    }, 200);
    return () => window.clearTimeout(id);
  }, [hitsoundMode, hitsoundBarMounted]);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const commentsRef = useRef<EditorCommentsHandle | null>(null);
  const clipboardAreaRef = useRef<HTMLDivElement | null>(null);
  const clipboardSizeRef = useRef<{ width: number; height: number } | null>(null);
  const ctxRef = useRef<CanvasRenderingContext2D | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const lowSpec = usePerformanceMode();
  const bgImgRef = useRef<HTMLImageElement | null>(null);
  const bgFadeStartRef = useRef(0);
  const parallaxRef = useRef({ x: 0, y: 0, tx: 0, ty: 0 });
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const videoSeekTargetRef = useRef<number | null>(null);
  // The skin's stage, notes and HUD, drawn by lib/skin. Null without a skin.
  const skinRendererRef = useRef<ManiaSkinRenderer | null>(null);
  const skinHudRef = useRef<ManiaSkinHud | null>(null);
  /** How many of the run's judgements have already lit their column. */
  const lightingSeenRef = useRef(0);
  const shiftActiveRef = useRef(false);
  const selectedNoteIdsRef = useRef<Set<string>>(new Set());
  const propsRef = useRef(props);
  propsRef.current = props;
  const [patternImage, setPatternImage] = useState<Parameters<typeof renderPatternCard>[0] | null>(null);
  const openPatternImage = useCallback(() => {
    const p = propsRef.current;
    const notes = p.notes.filter(n => selectedNoteIdsRef.current.has(n.id));
    if (notes.length) setPatternImage({ notes, keyCount: p.keyCount, timingPoints: p.timingPoints,
      title: p.patternTitle ?? t("editor.patternSelection"), difficulty: p.difficultyName ?? "", upscroll: p.upscroll });
  }, []);
  const dirtyRef = useRef(true);
  dirtyRef.current = true;
  const scheduleFrameRef = useRef<() => void>(() => {});
  const markDirty = useCallback(() => {
    dirtyRef.current = true;
    scheduleFrameRef.current();
  }, []);
  const showCommentOverlay = !!props.comments?.length && !!props.onOpenComment && !props.playtestMode && !props.zenMode;
  const showClipboard = !props.playtestMode && !props.hideClipboard && (history.length > 0 || !!props.mobile);
  useLayoutEffect(() => {
    const area = clipboardAreaRef.current;
    if (!showCommentOverlay || !showClipboard || !area || props.mobile) return;
    // Include the animated corner offset in the measured box. History, HUD
    // and UI scale changes then update the reservation outside the draw loop.
    const measure = () => {
      clipboardSizeRef.current = { width: area.offsetWidth, height: area.offsetHeight };
      markDirty();
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(area, { box: "border-box" });
    return () => {
      observer.disconnect();
      clipboardSizeRef.current = null;
    };
  }, [showCommentOverlay, showClipboard, props.mobile, markDirty]);
  // A render only flags the canvas, and the frame loop sleeps while nothing
  // moves. Reopening the comment overlay also needs a fresh frame projection.
  useEffect(() => {
    markDirty();
  }, [
    props.waveformTransparency,
    props.dimBackground,
    props.backgroundBlur,
    showCommentOverlay,
    markDirty,
  ]);
  const renderTimeRef = useRef(
    props.smoothScrolling === false
      ? props.getCurrentTime()
      : props.getVisualCurrentTime(),
  );
  const seenSeekRevisionRef = useRef(props.seekSignal?.revision ?? 0);
  const scrollStepperRef = useRef(createWheelStepper());
  const snapStepperRef = useRef(createWheelStepper());
  const pinchStepperRef = useRef(createWheelStepper());
  /** Whether Ctrl itself is down, which a trackpad pinch's Ctrl+wheel lacks. */
  const ctrlHeldRef = useRef(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      ctrlHeldRef.current = e.ctrlKey;
    };
    const onBlur = () => {
      ctrlHeldRef.current = false;
    };
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("keyup", onKey, true);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("keyup", onKey, true);
      window.removeEventListener("blur", onBlur);
    };
  }, []);
  const pendingInteractiveSeekRef = useRef<{
    time: number;
    transition: AudioSeekTransition;
  } | null>(null);
  const interactiveSeekRafRef = useRef(0);
  const locallyFlushedSeekRef = useRef<AudioSeekRequest[]>([]);
  const liveCurrentTime = useCallback(() => renderTimeRef.current, []);
  const smoothScrollSpeedRef = useRef(props.view.scrollSpeed);
  // A run starts at its own scroll speed instead of easing into it.
  const scrollModeRef = useRef(props.playtestMode);
  if (scrollModeRef.current !== props.playtestMode) {
    scrollModeRef.current = props.playtestMode;
    smoothScrollSpeedRef.current = props.view.scrollSpeed;
  }
  const smoothScaleRef = useRef(props.playfieldScale || 1);
  const lastMotionFrameRef = useRef(
    typeof performance !== "undefined" ? performance.now() : 0,
  );

  const flushInteractiveSeek = useCallback(() => {
    if (interactiveSeekRafRef.current) {
      cancelAnimationFrame(interactiveSeekRafRef.current);
      interactiveSeekRafRef.current = 0;
    }
    const pending = pendingInteractiveSeekRef.current;
    pendingInteractiveSeekRef.current = null;
    if (!pending) return;

    locallyFlushedSeekRef.current.push(pending);
    if (locallyFlushedSeekRef.current.length > 8) {
      locallyFlushedSeekRef.current.shift();
    }
    propsRef.current.onSeek(pending.time, pending.transition);
    markDirty();
  }, [markDirty]);

  const scheduleInteractiveSeek = useCallback(
    (time: number, transition: AudioSeekTransition) => {
      pendingInteractiveSeekRef.current = { time, transition };
      if (!interactiveSeekRafRef.current) {
        interactiveSeekRafRef.current = requestAnimationFrame(
          flushInteractiveSeek,
        );
      }
    },
    [flushInteractiveSeek],
  );

  useEffect(
    () => () => {
      cancelAnimationFrame(interactiveSeekRafRef.current);
      interactiveSeekRafRef.current = 0;
      pendingInteractiveSeekRef.current = null;
      locallyFlushedSeekRef.current = [];
    },
    [],
  );

  useLayoutEffect(() => {
    const signal = props.seekSignal;
    if (!signal || signal.revision === seenSeekRevisionRef.current) return;
    seenSeekRevisionRef.current = signal.revision;

    const remainingLocalSeeks = consumeLocalSeekSignal(
      locallyFlushedSeekRef.current,
      signal,
    );
    if (remainingLocalSeeks !== null) {
      locallyFlushedSeekRef.current = remainingLocalSeeks;
      markDirty();
      return;
    }

    // An external timeline seek always wins over input that is merely queued
    // inside this canvas.
    locallyFlushedSeekRef.current = [];
    cancelAnimationFrame(interactiveSeekRafRef.current);
    interactiveSeekRafRef.current = 0;
    pendingInteractiveSeekRef.current = null;
    markDirty();
  }, [props.seekSignal, markDirty]);

  const getCurrentTimeProp = props.getCurrentTime;
  const timeScaleProp = props.timeScale;
  const isPlayingProp = props.isPlaying;
  useEffect(() => {
    const now = performance.now();
    const targetTime =
      propsRef.current.smoothScrolling === false
        ? getCurrentTimeProp()
        : propsRef.current.getVisualCurrentTime(now);
    if (!Number.isFinite(targetTime)) return;
    renderTimeRef.current = targetTime;
    markDirty();
  }, [getCurrentTimeProp, timeScaleProp, isPlayingProp, markDirty]);
  // SV warp eases in/out so toggling playback never snaps note positions.
  // The anchor (scroll position of the playhead) is computed once per frame;
  // timeToY/yToTime would otherwise pay a second binary search per call.
  const svBlendRef = useRef(0);
  const svAnchorPosRef = useRef(0);
  const svMap = useCallback(
    () =>
      buildSvMap(propsRef.current.timingPoints, {
        bpmScroll: propsRef.current.svBpmScroll !== false,
      }),
    [],
  );

  const sizeRef = useRef({ width: 800, height: 600, dpr: 1 });
  const fpsHudRef = useRef({
    show:
      typeof window !== "undefined" &&
      new URLSearchParams(window.location.search).has("fps"),
    frames: 0,
    windowStart: typeof performance !== "undefined" ? performance.now() : 0,
    fps: 0,
    drawMs: 0,
  });
  const mouseRef = useRef<{ x: number; y: number; inside: boolean }>({
    x: 0,
    y: 0,
    inside: false,
  });
  const dragRef = useRef<DragState | null>(null);
  const selectionDragRef = useRef<SelectionDragState | null>(null);
  const moveDragRef = useRef<MoveDragState | null>(null);
  const draggedClipRef = useRef<Clip | null>(null);
  const clipDropPreviewRef = useRef<ClipDropPreview | null>(null);
  const selectionAutoscrollTimeRef = useRef<number | null>(null);
  const selectionAutoscrollRafRef = useRef(0);
  const boxSelectCapturedRef = useRef(false);

  const focusCanvas = () => {
    const el = canvasRef.current;
    if (!el) return;
    el.dataset.pointerFocus = "";
    el.focus({ preventScroll: true });
  };
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(
    new Map(),
  );
  const scrubRef = useRef<{ time: number; lastMidY: number; distance?: number; speed?: number } | null>(null);
  const touchSessionRef = useRef(false);
  const touchTapRef = useRef<{ x: number; y: number; toggle?: string; erase?: string } | null>(null);

  const clearClipDrag = useCallback(() => {
    draggedClipRef.current = null;
    clipDropPreviewRef.current = null;
    markDirty();
  }, [markDirty]);

  useEffect(() => {
    window.addEventListener("dragend", clearClipDrag);
    window.addEventListener("blur", clearClipDrag);
    return () => {
      window.removeEventListener("dragend", clearClipDrag);
      window.removeEventListener("blur", clearClipDrag);
    };
  }, [clearClipDrag]);

  useEffect(() => {
    if (props.readOnly || props.playtestMode) clearClipDrag();
  }, [props.readOnly, props.playtestMode, clearClipDrag]);

  const setSelection = useCallback((ids: Set<string>) => {
    selectedNoteIdsRef.current = ids;
    setSelectionCount(ids.size);
    setSelectionVersion((v) => v + 1);
    markDirty();
    const report = propsRef.current.onSelectionRange;
    if (!report) return;
    if (!ids.size) {
      report(null);
      return;
    }
    let start = Infinity;
    let end = -Infinity;
    for (const n of propsRef.current.notes) {
      if (!ids.has(n.id)) continue;
      if (n.startTime < start) start = n.startTime;
      const tail = n.endTime ?? n.startTime;
      if (tail > end) end = tail;
    }
    report(
      Number.isFinite(start) ? { start, end, count: ids.size, ids } : null,
    );
  }, [markDirty]);

  useLayoutEffect(() => {
    const selected = selectedNoteIdsRef.current;
    if (!selected.size) return;
    setSelection(
      new Set(props.notes.filter((n) => selected.has(n.id)).map((n) => n.id)),
    );
  }, [props.notes, setSelection]);

  useEffect(() => {
    if (!props.playtestMode) return;
    setSelection(new Set());
    shiftActiveRef.current = false;
    setShiftActive(false);
    setHitsoundMode(false);
    mouseRef.current.inside = false;
    dragRef.current = null;
    selectionDragRef.current = null;
    selectionAutoscrollTimeRef.current = null;
    moveDragRef.current = null;
  }, [props.playtestMode, setSelection]);

  // A sideways drag that landed on other notes waits here for Swap or
  // Cancel, with the canvas drawing the swap in place meanwhile.
  const [laneSwap, setLaneSwapState] = useState<PendingLaneSwap | null>(null);
  const laneSwapRef = useRef<PendingLaneSwap | null>(null);
  const laneSwapBoxRef = useRef<HTMLDivElement | null>(null);
  // Notes in the way that couldn't trade lanes, outlined in red for a moment.
  const laneSwapStuckRef = useRef<Set<string> | null>(null);
  const setLaneSwap = useCallback((next: PendingLaneSwap | null) => {
    laneSwapRef.current = next;
    setLaneSwapState(next);
    markDirty();
  }, [markDirty]);
  const confirmLaneSwap = useCallback(() => {
    const swap = laneSwapRef.current;
    if (!swap) return;
    setLaneSwap(null);
    if (propsRef.current.notes !== swap.base) return;
    // One update, so a single undo puts both back.
    propsRef.current.onMoveNotes([...swap.moved, ...swap.displaced]);
  }, [setLaneSwap]);
  const flashStuckNotes = useCallback((notes: ManiaNote[]) => {
    const ids = new Set(notes.map((n) => n.id));
    laneSwapStuckRef.current = ids;
    markDirty();
    window.setTimeout(() => {
      if (laneSwapStuckRef.current !== ids) return;
      laneSwapStuckRef.current = null;
      markDirty();
    }, 1600);
  }, [markDirty]);

  useEffect(() => {
    const swap = laneSwapRef.current;
    if (swap && (swap.base !== props.notes || props.playtestMode || props.readOnly)) {
      setLaneSwap(null);
    }
  }, [props.notes, props.playtestMode, props.readOnly, setLaneSwap]);

  useEffect(() => {
    if (!laneSwap) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Enter" && e.key !== "Escape") return;
      // Enter on one of the popover's own buttons presses that button.
      if (e.key === "Enter" && laneSwapBoxRef.current?.contains(e.target as Node)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.key === "Enter") confirmLaneSwap();
      else setLaneSwap(null);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [laneSwap, confirmLaneSwap, setLaneSwap]);

  // Opens beside the pointer, flipping above it near the bottom edge.
  useLayoutEffect(() => {
    const box = laneSwapBoxRef.current;
    const wrap = wrapRef.current;
    if (!box || !wrap || !laneSwap) return;
    const gap = 14;
    const w = box.offsetWidth;
    const h = box.offsetHeight;
    const left = Math.min(
      Math.max(laneSwap.x - w / 2, 8),
      Math.max(8, wrap.clientWidth - w - 8),
    );
    const top =
      laneSwap.y + gap + h <= wrap.clientHeight - 8
        ? laneSwap.y + gap
        : Math.max(8, laneSwap.y - gap - h);
    box.style.left = `${left}px`;
    box.style.top = `${top}px`;
  }, [laneSwap]);

  const inBounds = useCallback((from: number, to = from) => {
    const { lo, hi } = playableBounds(propsRef.current);
    return from >= lo - 0.5 && to <= hi + 0.5;
  }, []);

  const copyNotes = useCallback((): Clip | null => {
    const { notes, timingPoints } = propsRef.current;
    const selected = notes.filter((n) => selectedNoteIdsRef.current.has(n.id));
    if (!selected.length) {
      setClipboardStatus(t("editor.selectToCopy"));
      return null;
    }
    const timestamp = formatOsuTimestamp(selected) ?? undefined;
    const clip: Clip = {
      kind: "notes",
      id: uid("clip"),
      notes: notesToPattern(selected, timingPoints),
      timestamp,
    };
    pushClip(clip);
    // The system clipboard gets the osu! timestamp, as stable's editor copies
    // it, so the selection pastes into a modding post or Discord as a link.
    if (timestamp) void navigator.clipboard?.writeText(timestamp).catch(() => {});
    setClipboardStatus(
      t("editor.copiedNotes", { count: selected.length }),
    );
    return clip;
  }, []);

  // Shortcuts and buttons share these, so each sounds the same either way,
  // and only when it did something.
  const copySelection = useCallback((): Clip | null => {
    const clip = copyNotes();
    if (clip) playUiSound("copy");
    return clip;
  }, [copyNotes]);

  const deleteSelection = useCallback(() => {
    if (propsRef.current.readOnly) return;
    const ids = [...selectedNoteIdsRef.current];
    if (!ids.length) return;
    propsRef.current.onDeleteNotes(ids);
    setSelection(new Set());
  }, [setSelection]);

  const cutSelection = useCallback(() => {
    if (propsRef.current.readOnly) return;
    if (!copyNotes()) return;
    deleteSelection();
    playUiSound("cut");
  }, [copyNotes, deleteSelection]);

  /**
   * Run a transform over the selected notes and commit it, unless the result
   * would leave the playfield or land on an unselected note. Returns whether
   * the transform was committed.
   */
  const transformSelection = useCallback(
    (
      transform: (selected: ManiaNote[], keyCount: number) => ManiaNote[],
    ): boolean => {
      if (propsRef.current.readOnly) return false;
      const ids = selectedNoteIdsRef.current;
      if (!ids.size) return false;
      const { notes, keyCount } = propsRef.current;
      const selected = notes.filter((n) => ids.has(n.id));
      if (!selected.length) return false;
      const moved = transform(selected, keyCount);
      if (moved === selected) return false;
      const boundedIds = new Set(
        selected
          .filter((n) => inBounds(n.startTime, n.endTime ?? n.startTime))
          .map((n) => n.id),
      );
      if (
        moved.some(
          (n) =>
            n.startTime < 0 ||
            n.column < 0 ||
            n.column >= keyCount ||
            (!inBounds(n.startTime, n.endTime ?? n.startTime) &&
              boundedIds.has(n.id)),
        )
      ) {
        return false;
      }
      const movedById = new Map(moved.map((note) => [note.id, note]));
      const next = notes.map((n) => movedById.get(n.id) ?? n);
      if (hasNoteCollisions(next)) {
        return false;
      }
      propsRef.current.onMoveNotes(moved);
      return true;
    },
    [inBounds],
  );

  const mirrorSelection = useCallback(() => {
    transformSelection(mirrorColumns);
  }, [transformSelection]);

  const reverseSelection = useCallback(() => {
    transformSelection((selected) => reverseTime(selected));
  }, [transformSelection]);

  const scaleSelection = useCallback(
    (factor: number) => {
      transformSelection((selected) => scaleTime(selected, factor));
    },
    [transformSelection],
  );

  const shuffleSelection = useCallback(() => {
    // A shuffle can land on unselected notes; just re-roll a few times.
    for (let attempt = 0; attempt < 10; attempt++) {
      if (transformSelection((sel, keyCount) => shuffleColumns(sel, keyCount))) {
        return;
      }
    }
  }, [transformSelection]);

  const nudgeSelection = useCallback(
    (dir: "earlier" | "later" | "left" | "right") => {
      transformSelection((selected) => {
        if (dir === "left" || dir === "right") {
          const d = dir === "left" ? -1 : 1;
          return selected.map((n) => ({ ...n, column: n.column + d }));
        }
        const { timingPoints, view } = propsRef.current;
        const sign = dir === "later" ? 1 : -1;
        return selected.map((n) => {
          const start = stepToSnap(
            n.startTime,
            timingPoints,
            view.snapDivisor,
            sign,
          );
          const delta = start - n.startTime;
          return {
            ...n,
            startTime: start,
            endTime: n.endTime !== undefined ? n.endTime + delta : undefined,
          };
        });
      });
    },
    [transformSelection],
  );

  const paste = useCallback(() => {
    if (propsRef.current.readOnly) return;
    const clip = activeClip(getClipboard());
    if (!clip) {
      setClipboardStatus(t("editor.copyBeforePaste"));
      return;
    }
    if (clip.kind === "difficulty") {
      propsRef.current.onPasteDifficulty?.(clip);
      playUiSound("paste");
      return;
    }
    const { timingPoints, view, keyCount, notes } = propsRef.current;
    const currentTime =
      pendingInteractiveSeekRef.current?.time ?? propsRef.current.getCurrentTime();
    const result = prepareNotePaste(
      clip.notes,
      currentTime,
      keyCount,
      timingPoints,
      view.snapDivisor,
      notes,
      playableBounds(propsRef.current),
    );
    setClipboardStatus(result.message);
    if (!result.notes.length) return;
    propsRef.current.onAddNotes(result.notes);
    setSelection(new Set(result.notes.map((n) => n.id)));
    playUiSound("paste");
  }, [setSelection]);

  /** Jumps to an osu! timestamp and selects the notes it names that are here. */
  const goToOsuTimestamp = useCallback(
    (stamp: OsuTimestamp, transition?: AudioSeekTransition) => {
      const { notes, timingPoints } = propsRef.current;
      pendingInteractiveSeekRef.current = null;
      propsRef.current.onSeek(stamp.time, transition);
      const clock = formatOsuClock(stamp.time);
      const named = stamp.notes.length;
      if (!named) {
        setClipboardStatus(t("editor.jumped", { clock }));
        return;
      }
      const found = notesAtOsuTimestamp(stamp, notes, timingPoints);
      setSelection(new Set(found.map((n) => n.id)));
      setClipboardStatus(
        found.length >= named
          ? t("editor.jumpedSelected", { clock, count: named })
          : found.length
            ? t("editor.jumpedSomeSelected", { clock, found: found.length, count: named })
            : named === 1
              ? t("editor.jumpedNoteMissing", { clock })
              : t("editor.jumpedNotesMissing", { clock, count: named }),
      );
    },
    [setSelection],
  );

  const { timestampRequest, onTimestampHandled } = props;
  useEffect(() => {
    if (!timestampRequest) return;
    goToOsuTimestamp(timestampRequest, "smooth");
    onTimestampHandled?.();
  }, [timestampRequest, onTimestampHandled, goToOsuTimestamp]);

  /**
   * Ctrl+V: an osu! timestamp or osu://edit link on the system clipboard, from
   * a modding thread or Discord, jumps to it and selects its notes. Anything
   * else, including the timestamp Cascade's own copy left there, pastes the
   * copied notes as before.
   */
  const pasteFromKeyboard = useCallback(() => {
    const canvas = canvasRef.current;
    const pointerFocus = canvas?.dataset.pointerFocus;
    void catchPastedText().then((text) => {
      // The hidden paste field blurred the canvas; keep its focus ring as it was.
      if (canvas && pointerFocus !== undefined && document.activeElement === canvas) {
        canvas.dataset.pointerFocus = pointerFocus;
      }
      const stamp = text ? parseOsuTimestamp(text) : null;
      // Any copy in the pasteboard counts, not just the active one: picking an
      // older entry leaves the newest copy's timestamp on the system clipboard.
      const ownCopy =
        !!text &&
        getClipboard().entries.some(
          (e) => e.kind === "notes" && e.timestamp?.trim() === text.trim(),
        );
      if (stamp && !ownCopy) goToOsuTimestamp(stamp);
      else paste();
    });
  }, [goToOsuTimestamp, paste]);

  const toggleAddition = useCallback((bit: number) => {
    if (propsRef.current.readOnly) return;
    const ids = selectedNoteIdsRef.current;
    if (ids.size) {
      const selected = propsRef.current.notes.filter((n) => ids.has(n.id));
      const allHave = selected.every((n) => ((n.hitSound ?? 0) & bit) !== 0);
      const updated = selected.map((n) => {
        const cur = n.hitSound ?? 0;
        return { ...n, hitSound: (allHave ? cur & ~bit : cur | bit) || undefined };
      });
      propsRef.current.onMoveNotes(updated);
    } else {
      propsRef.current.onCurrentHitSound((propsRef.current.currentHitSound ?? 0) ^ bit);
    }
  }, []);

  const setSampleSet = useCallback((set: number) => {
    if (propsRef.current.readOnly) return;
    propsRef.current.onCurrentSampleSet(set);
    const ids = selectedNoteIdsRef.current;
    if (ids.size) {
      const selected = propsRef.current.notes.filter((n) => ids.has(n.id));
      const updated = selected.map((n) => ({
        ...n,
        sampleSet: set || undefined,
      }));
      propsRef.current.onMoveNotes(updated);
    }
  }, []);
  useEditorKeys({
    keyboardShortcuts: props.keyboardShortcuts,
    canvasRef,
    copySelection,
    cutSelection,
    deleteSelection,
    dragRef,
    hitsoundModeRef,
    interactionModeRef,
    markDirty,
    mirrorSelection,
    moveDragRef,
    nudgeSelection,
    openPatternImage,
    pasteFromKeyboard,
    placementToolRef,
    propsRef,
    reverseSelection,
    scaleSelection,
    selectedNoteIdsRef,
    selectionAutoscrollTimeRef,
    selectionDragRef,
    setHitsoundMode,
    setInteractionMode,
    setReceptorsOn,
    setSelection,
    setShiftActive,
    setTailHover,
    shiftActiveRef,
    shuffleSelection,
    toggleAddition,
  });

  useEffect(() => {
    if (!props.backgroundUrl) {
      bgImgRef.current = null;
      bgFadeStartRef.current = 0;
      shownBackground = null;
      return;
    }
    const url = props.backgroundUrl;
    const key = props.backgroundKey ?? url;
    if (shownBackground?.key === key) {
      bgImgRef.current = shownBackground.img;
      bgFadeStartRef.current = 0;
      markDirty();
      return;
    }
    const img = new Image();
    img.src = url;
    img.onload = () => {
      if (propsRef.current.backgroundUrl !== url) return;
      shownBackground = { key, img };
      bgImgRef.current = img;
      bgFadeStartRef.current = performance.now();
      markDirty();
    };
  }, [props.backgroundUrl, props.backgroundKey, markDirty]);

  useEffect(() => {
    if (!props.videoUrl) {
      videoRef.current = null;
      videoSeekTargetRef.current = null;
      return;
    }
    const video = document.createElement("video");
    video.src = props.videoUrl;
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    const onSeeked = () => {
      videoSeekTargetRef.current = null;
      markDirty();
    };
    video.addEventListener("loadeddata", markDirty);
    video.addEventListener("seeked", onSeeked);
    videoRef.current = video;
    return () => {
      video.removeEventListener("loadeddata", markDirty);
      video.removeEventListener("seeked", onSeeked);
      video.pause();
      video.removeAttribute("src");
      video.load();
      if (videoRef.current === video) {
        videoRef.current = null;
        videoSeekTargetRef.current = null;
      }
    };
  }, [props.videoUrl, markDirty]);

  useEffect(() => {
    const skin = props.skin;
    if (!skin || skin.textures.isDisposed) {
      skinRendererRef.current = null;
      skinHudRef.current = null;
      markDirty();
      return;
    }
    const renderer = new ManiaSkinRenderer(skin.assets, skin.textures);
    skinRendererRef.current = renderer;
    skinHudRef.current = new ManiaSkinHud(skin.assets, skin.textures);
    lightingSeenRef.current = 0;
    let cancelled = false;
    // Images decode in the background; the stage draws as they arrive.
    void renderer.ready.then(() => {
      if (!cancelled) markDirty();
    });
    markDirty();
    return () => {
      cancelled = true;
    };
  }, [props.skin, markDirty]);

  const updateSmoothMotion = useCallback((frameNow = performance.now()) => {
    const now = frameNow;
    const last = lastMotionFrameRef.current || now;
    const elapsedSeconds = Math.max(0, (now - last) / 1000);
    const dt = Math.min(0.08, elapsedSeconds);
    lastMotionFrameRef.current = now;
    let moving = false;

    const visualTargetTime =
      propsRef.current.smoothScrolling === false
        ? propsRef.current.getCurrentTime()
        : propsRef.current.getVisualCurrentTime(now);
    if (Number.isFinite(visualTargetTime)) {
      const cur = renderTimeRef.current;
      if (cur !== visualTargetTime) {
        renderTimeRef.current = visualTargetTime;
        moving = true;
      }
      if (
        propsRef.current.smoothScrolling !== false &&
        propsRef.current.isVisualSeekActive(now)
      ) {
        moving = true;
      }
    }

    const targetScale = propsRef.current.playfieldScale || 1;
    const curScale = smoothScaleRef.current;
    if (Math.abs(targetScale - curScale) < 0.002) {
      if (curScale !== targetScale) moving = true;
      smoothScaleRef.current = targetScale;
    } else {
      smoothScaleRef.current =
        curScale +
        (targetScale - curScale) * (1 - Math.exp(-SCROLL_SPEED_EASE * dt));
      moving = true;
    }

    const targetBlend = propsRef.current.svPreview ? 1 : 0;
    const curBlend = svBlendRef.current;
    if (Math.abs(targetBlend - curBlend) < 0.005) {
      if (curBlend !== targetBlend) moving = true;
      svBlendRef.current = targetBlend;
    } else {
      svBlendRef.current =
        curBlend +
        (targetBlend - curBlend) * (1 - Math.exp(-SCROLL_SPEED_EASE * dt));
      moving = true;
    }
    if (svBlendRef.current > 0) {
      svAnchorPosRef.current = svPositionAt(
        svMap(),
        renderTimeRef.current,
        svBlendRef.current,
      );
    }

    const par = parallaxRef.current;
    const dx = par.tx - par.x;
    const dy = par.ty - par.y;
    if (Math.abs(dx) < 0.05 && Math.abs(dy) < 0.05) {
      if (par.x !== par.tx || par.y !== par.ty) moving = true;
      par.x = par.tx;
      par.y = par.ty;
    } else {
      const parAmount = 1 - Math.exp(-PARALLAX_EASE * dt);
      par.x += dx * parAmount;
      par.y += dy * parAmount;
      moving = true;
    }

    const target = propsRef.current.view.scrollSpeed;
    const current = smoothScrollSpeedRef.current;
    if (!Number.isFinite(target)) return moving;
    if (Math.abs(target - current) < 0.01) {
      if (current !== target) moving = true;
      smoothScrollSpeedRef.current = target;
      return moving;
    }
    const amount = 1 - Math.exp(-SCROLL_SPEED_EASE * dt);
    smoothScrollSpeedRef.current = current + (target - current) * amount;
    return true;
  }, [svMap]);

  /** The skin renderer, when there is one for this key count. */
  const skinFor = useCallback((): ManiaSkinRenderer | null => {
    const renderer = skinRendererRef.current;
    return renderer && renderer.assets.columns.length === propsRef.current.keyCount
      ? renderer
      : null;
  }, []);

  // A run in osu! skin layout places the stage as osu!stable does (see
  // lib/skin/layout); the layout only changes with the canvas size, so it is
  // kept until then.
  const osuStageCacheRef = useRef<{ key: string; renderer: ManiaSkinRenderer; layout: ManiaStageLayout } | null>(null);
  const osuStage = useCallback((): ManiaStageLayout | null => {
    const p = propsRef.current;
    if (!p.playtestMode || !p.osuLayout) return null;
    const renderer = skinFor();
    if (!renderer) return null;
    const { width, height } = sizeRef.current;
    const up = p.upscroll === true;
    const scale = p.osuScale ?? 1;
    const hitOffset = p.hitPosition ?? 0;
    const key = `${width}|${height}|${up}|${scale}|${hitOffset}`;
    const cached = osuStageCacheRef.current;
    if (cached && cached.key === key && cached.renderer === renderer) return cached.layout;
    const layout = osuStageLayout(renderer.config, width, height, up, { scale, hitOffset });
    osuStageCacheRef.current = { key, renderer, layout };
    return layout;
  }, [skinFor]);

  // osu! puts the judgement line at HitPosition 402 of its 480-unit stage, a
  // sixth of the way up. The editor's fixed 96px matches that in a full-height
  // pane but sits a third of the way up a short one, so a small pane follows
  // the ratio instead and a skin's receptors land where they belong. In osu!
  // layout the skin's own HitPosition decides.
  const hitLineInset = useCallback(() => {
    const stage = osuStage();
    if (stage) return stage.upsideDown ? stage.hitY : sizeRef.current.height - stage.hitY;
    return Math.min(PLAYHEAD_FROM_BOTTOM, sizeRef.current.height * 0.16);
  }, [osuStage]);

  const ppms = useCallback(() => {
    const scrollSpeed = smoothScrollSpeedRef.current;
    if (propsRef.current.playtestMode) {
      // A run scrolls as osu! does: the same speed setting gives the same
      // note speed for the same screen height, wherever the line sits.
      const stage = osuStage();
      const screen = stage ? stage.bottom - stage.top : sizeRef.current.height;
      return osuScrollPxPerMs(Math.max(1, screen), scrollSpeed);
    }
    const visibleHeight = Math.max(1, sizeRef.current.height - hitLineInset());
    return (visibleHeight * scrollSpeed) / MANIA_MAX_TIME_RANGE;
  }, [hitLineInset, osuStage]);

  const playheadY = useCallback(() => {
    const p = propsRef.current;
    // The skin's HitPosition is the line in osu! layout; Cascade's own offset
    // would move it away from the skin's receptors.
    const offset = osuStage() ? 0 : (p.hitPosition ?? 0);
    const fromEdge = hitLineInset() + offset;
    return p.upscroll ? fromEdge : sizeRef.current.height - fromEdge;
  }, [hitLineInset, osuStage]);

  const scrollDir = useCallback(() => (propsRef.current.upscroll ? -1 : 1), []);

  const timeToY = useCallback(
    (t: number) => {
      const blend = svBlendRef.current;
      if (blend <= 0) {
        return playheadY() - scrollDir() * (t - liveCurrentTime()) * ppms();
      }
      return (
        playheadY() -
        scrollDir() *
          (svPositionAt(svMap(), t, blend) - svAnchorPosRef.current) *
          ppms()
      );
    },
    [liveCurrentTime, playheadY, ppms, scrollDir, svMap],
  );

  const yToTime = useCallback(
    (y: number) => {
      const blend = svBlendRef.current;
      if (blend <= 0) {
        return liveCurrentTime() + (scrollDir() * (playheadY() - y)) / ppms();
      }
      // Exact inverse of timeToY — placement and box-select stay usable while
      // playback is warped.
      const pos =
        svAnchorPosRef.current + (scrollDir() * (playheadY() - y)) / ppms();
      return svTimeAt(svMap(), pos, blend);
    },
    [liveCurrentTime, playheadY, ppms, scrollDir, svMap],
  );

  const selectionScreenRect = useCallback(
    (selection: SelectionDragState): CanvasRect =>
      normalizeRect(
        selection.startX,
        timeToY(selection.startTime),
        selection.currentX,
        timeToY(selection.currentTime),
      ),
    [timeToY],
  );

  const laneGeometry = useCallback(() => {
    const stage = osuStage();
    if (stage) {
      const playfieldWidth = stage.right - stage.left;
      return {
        laneWidth: playfieldWidth / Math.max(1, stage.keys),
        playfieldWidth,
        originX: stage.left,
      };
    }
    const { width } = sizeRef.current;
    const keys = propsRef.current.keyCount;
    const scale = smoothScaleRef.current || 1;
    const requestedLaneWidth = Math.max(
      18,
      Math.min(64, Math.floor((width - 40) / keys)),
    ) * scale;
    const laneWidth = propsRef.current.mobile ? Math.min(requestedLaneWidth, Math.max(1, width - 16) / keys) : requestedLaneWidth;
    const playfieldWidth = laneWidth * keys;
    const originX = Math.floor((width - playfieldWidth) / 2);
    return { laneWidth, playfieldWidth, originX };
  }, [osuStage]);

  /**
   * The skin's stage for this frame: osu!'s layout during a run in osu!
   * layout, otherwise fitted to the editor's lanes. Null without a skin.
   */
  const laneStageCacheRef = useRef<{ key: string; renderer: ManiaSkinRenderer; layout: ManiaStageLayout } | null>(null);
  const skinStage = useCallback((): ManiaStageLayout | null => {
    const renderer = skinFor();
    if (!renderer) return null;
    const osu = osuStage();
    if (osu) return osu;
    const { laneWidth, originX } = laneGeometry();
    const hitY = playheadY();
    const { width, height } = sizeRef.current;
    const up = propsRef.current.upscroll === true;
    const key = `${laneWidth}|${originX}|${hitY}|${width}|${height}|${up}`;
    const cached = laneStageCacheRef.current;
    if (cached && cached.key === key && cached.renderer === renderer) return cached.layout;
    // The lanes are centred on the canvas; pinning the side art to its middle
    // (not the lanes', which round to whole pixels) keeps it still while zooming.
    const layout = laneStageLayout(renderer.config, {
      originX,
      laneWidth,
      hitY,
      height,
      upsideDown: up,
      centreX: width / 2,
    });
    laneStageCacheRef.current = { key, renderer, layout };
    return layout;
  }, [laneGeometry, osuStage, playheadY, skinFor]);

  const columnAtX = useCallback(
    (x: number) => {
      const stage = osuStage();
      if (stage) {
        // Gaps between spaced columns belong to the nearer column; past the
        // stage's edges nothing does.
        if (x < stage.left || x >= stage.right) return -1;
        const hit = columnAt(stage, x);
        return hit >= 0 ? hit : nearestColumn(stage, x);
      }
      const { laneWidth, originX } = laneGeometry();
      const col = Math.floor((x - originX) / laneWidth);
      if (col < 0 || col >= propsRef.current.keyCount) return -1;
      return col;
    },
    [laneGeometry, osuStage],
  );

  const laneColourScheme = props.laneColourScheme ?? "default";
  const laneColor = useCallback(
    (col: number) =>
      defaultLaneColour(col, propsRef.current.keyCount, laneColourScheme),
    [laneColourScheme],
  );

  // A skin has no note-tint setting: it colours notes by shipping images. When
  // it ships none for a column, the editor's own lane colours take over.
  const noteColor = laneColor;

  /**
   * The skin drawing notes right now: none while snap colours paint the
   * editor's own notes instead.
   */
  const noteSkin = useCallback((): ManiaSkinRenderer | null => {
    const p = propsRef.current;
    if (p.snapColours && !p.playtestMode) return null;
    return skinFor();
  }, [skinFor]);

  /**
   * How far past its end a long note's end handle reaches. A skin's tail art
   * does not count here, whatever its size: a transparent tail would
   * otherwise make an invisible grab zone past the end. Only the editor's own
   * cap, drawn when the skin has no hold art, sits beyond the end.
   */
  const tailReach = useCallback((column: number) => {
    if (noteSkin()?.hasHoldArt(column)) return 0;
    return NOTE_HEIGHT * (propsRef.current.noteHeightScale || 1);
  }, [noteSkin]);

  const noteBounds = useCallback(
    (
      note: ManiaNote,
      laneWidth: number,
      originX: number,
    ): CanvasRect | null => {
      const { keyCount } = propsRef.current;
      if (note.column < 0 || note.column >= keyCount) return null;
      const x = originX + note.column * laneWidth;
      const defaultNoteHeight =
        NOTE_HEIGHT * (propsRef.current.noteHeightScale || 1);
      const skin = noteSkin();
      const stage = skin ? skinStage() : null;
      const skinHeight = (part: "note" | "head") => {
        if (!skin || !stage) return 0;
        const art = part === "note" ? skin.hasNoteArt(note.column) : skin.hasHoldArt(note.column);
        return art ? skin.partHeight(stage, note.column, part) : 0;
      };

      const up = propsRef.current.upscroll === true;
      if (note.endTime !== undefined && note.endTime > note.startTime) {
        const yStart = timeToY(note.startTime);
        const yEnd = timeToY(note.endTime);
        const headH = skinHeight("head") || defaultNoteHeight;
        // A skin's hold reaches past its end by the art it draws there: half
        // a head of body, or a tail with something to show. A transparent
        // tail adds nothing, so it can't become an invisible box past the end.
        const tailH = skin?.hasHoldArt(note.column)
          ? stage
            ? skin.holdReach(stage, note.column)
            : 0
          : tailReach(note.column);
        const top = up
          ? Math.min(yStart, yEnd)
          : Math.min(yStart - headH, yEnd - tailH, yEnd);
        const bottom = up
          ? Math.max(yStart + headH, yEnd + tailH, yEnd)
          : Math.max(yStart, yEnd);
        return {
          x: x + 3,
          y: top,
          w: laneWidth - 6,
          h: Math.max(headH, bottom - top),
        };
      }

      const y = timeToY(note.startTime);
      const h = skinHeight("note") || defaultNoteHeight;
      return {
        x: x + 3,
        y: up ? y : y - h,
        w: laneWidth - 6,
        h,
      };
    },
    [timeToY, tailReach, noteSkin, skinStage],
  );

  const sortedNotes = useMemo(() => notesByTime(props.notes), [props.notes]);
  const sortedNotesRef = useRef(sortedNotes);
  sortedNotesRef.current = sortedNotes;

  const overlayBuffer = props.waveformOverlay?.buffer ?? null;
  const [overlayPeaks, setOverlayPeaks] = useState<Awaited<
    ReturnType<typeof computeWaveformOverlay>
  >>(null);
  useEffect(() => {
    setOverlayPeaks(null);
    if (!overlayBuffer) return;
    let cancelled = false;
    void computeWaveformOverlay(
      overlayBuffer.getChannelData(0),
      overlayBuffer.sampleRate,
      { shouldCancel: () => cancelled },
    ).then((result) => {
      if (!cancelled) setOverlayPeaks(result);
    });
    return () => {
      cancelled = true;
    };
  }, [overlayBuffer]);
  const overlayPeaksRef = useRef(overlayPeaks);
  overlayPeaksRef.current = overlayPeaks;


  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let ctx = ctxRef.current;
    if (!ctx || ctx.canvas !== canvas) {
      // Every frame paints an opaque background. Avoid a full-size alpha
      // surface and blend pass, especially on WebKitGTK's compositor.
      ctx = canvas.getContext("2d", { alpha: false });
      ctxRef.current = ctx;
    }
    if (!ctx) return;

    const { width, height, dpr } = sizeRef.current;

    const bw = Math.floor(width * dpr);
    const bh = Math.floor(height * dpr);
    if (canvas.width !== bw) canvas.width = bw;
    if (canvas.height !== bh) canvas.height = bh;

    const { notes, timingPoints, previewTime, view, keyCount, snapColours } =
      propsRef.current;
    const { laneWidth, playfieldWidth, originX } = laneGeometry();
    const phY = playheadY();
    const up = propsRef.current.upscroll === true;
    const skin = skinFor();
    const stage = skin ? skinStage() : null;
    const osuOn = !!(stage && osuStage());
    const nowMs = performance.now();
    const boundsRef = propsRef.current.playfieldBoundsRef;
    if (boundsRef) {
      boundsRef.current = { left: originX, width: playfieldWidth, hitY: phY, height };
    }

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.fillStyle = "#0f0f14";
    ctx.fillRect(0, 0, width, height);

    const ct = liveCurrentTime();
    const inKiai = kiaiAt(ct, timingPoints);
    let beatFlash = 0;
    if (inKiai) {
      const tp = activeTimingAt(ct, timingPoints);
      const bl = tp ? beatLength(tp.bpm) * 2 : 0;
      if (bl > 0) {
        const phase = ((((ct - tp.time) % bl) + bl) % bl) / bl;
        beatFlash = Math.pow(1 - phase, 2);
      }
    }

    const video = videoRef.current;
    let videoFrame: HTMLVideoElement | null = null;
    if (video && video.readyState >= 2 && video.videoWidth > 0) {
      // Map time -> real seconds inside the video file.
      const scale = propsRef.current.timeScale ?? 1;
      // The note field may glide through an explicit seek, but decoding every
      // intermediate video timestamp would turn that polish into a seek storm.
      // Move the video straight to the accepted destination instead.
      const videoMapTime = propsRef.current.getCurrentTime();
      const targetSec =
        ((videoMapTime - (propsRef.current.videoOffsetMs ?? 0)) * scale) / 1000;
      const rate = (propsRef.current.playbackRate ?? 1) * scale;
      if (video.playbackRate !== rate) video.playbackRate = rate;
      const inRange =
        targetSec >= 0 &&
        (!Number.isFinite(video.duration) || targetSec < video.duration);
      const seekVideoToLatest = (tolerance: number) => {
        const requested = videoSeekTargetRef.current;
        if (
          Math.abs(video.currentTime - targetSec) <= tolerance ||
          (requested !== null && Math.abs(requested - targetSec) <= tolerance)
        ) {
          return;
        }
        try {
          video.currentTime = targetSec;
          videoSeekTargetRef.current = targetSec;
        } catch {
        }
      };
      if (propsRef.current.isPlaying && inRange) {
        if (video.paused) {
          seekVideoToLatest(0.05);
          void video.play().catch(() => {});
        } else {
          seekVideoToLatest(0.2);
        }
      } else {
        if (!video.paused) video.pause();
        if (inRange) seekVideoToLatest(0.05);
      }
      if (inRange) videoFrame = video;
    }

    const bg = videoFrame ?? bgImgRef.current;
    if (bg) {
      let eased = 1;
      if (!videoFrame) {
        const elapsed =
          performance.now() - bgFadeStartRef.current - BACKGROUND_FADE_DELAY_MS;
        const progress =
          bgFadeStartRef.current > 0
            ? Math.min(1, Math.max(0, elapsed / BACKGROUND_FADE_MS))
            : 1;
        eased = 1 - Math.pow(1 - progress, 3);
      }
      const dimT = Math.max(
        0,
        Math.min(1, (propsRef.current.dimBackground ?? 100) / 100),
      );
      ctx.globalAlpha = eased;
      const par = parallaxRef.current;
      // The picture is drawn larger than the view by as far as the parallax can
      // move it at the current strength, so its edge never slides into view. A
      // blur pulls the edges inward too, so its radius is added on top; without
      // it the corners fade to nothing. The filter is cleared again before the
      // dim overlay so only the picture is softened, never the dim or anything
      // drawn after it.
      const blur = Math.max(0, propsRef.current.backgroundBlur ?? 0);
      const spread = Math.ceil(PARALLAX_PX * parallaxScale()) + 1 + blur * 2;
      if (blur > 0) ctx.filter = `blur(${blur}px)`;
      drawCover(
        ctx,
        bg,
        par.x - spread,
        par.y - spread,
        width + spread * 2,
        height + spread * 2,
      );
      if (blur > 0) ctx.filter = "none";
      const overlayAlpha = Math.max(0, Math.min(1, dimT - beatFlash * 0.05)) * eased;
      if (overlayAlpha > 0) {
        ctx.globalAlpha = overlayAlpha;
        ctx.fillStyle = "#000";
        ctx.fillRect(0, 0, width, height);
      }
      ctx.globalAlpha = 1;
    }

    // The editor dims its lanes so notes read against any background; in
    // osu! layout only what the skin draws is there.
    if (!osuOn) {
      ctx.fillStyle = "rgba(0,0,0,0.45)";
      ctx.fillRect(originX, 0, playfieldWidth, height);
    }

    // The skin's stage: frame, column backgrounds (ColourN, which osu!
    // defaults to opaque black and skin art is drawn against), column lines
    // and the hit target.
    if (skin && stage) skin.drawStageBackground(ctx, stage, { sides: propsRef.current.skinStageArt !== false });

    // Lane dividers help place notes; a playtest plays without them.
    if (!propsRef.current.playtestMode) {
      ctx.strokeStyle = "rgba(255,255,255,0.08)";
      ctx.lineWidth = 1;
      for (let c = 0; c <= keyCount; c++) {
        const x = originX + c * laneWidth + 0.5;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
      }
    }

    const flash = propsRef.current.laneFlash;
    if (flash && flash.column >= 0 && flash.column < keyCount) {
      const strength = laneFlashStrength(performance.now() - flash.at, reduceMotion());
      if (strength > 0) {
        const x = originX + flash.column * laneWidth;
        ctx.save();
        ctx.fillStyle = "#ffffff";
        ctx.globalAlpha = 0.36 * strength;
        ctx.fillRect(x, 0, laneWidth, height);
        ctx.globalAlpha = 0.9 * strength;
        ctx.fillRect(x, 0, 2, height);
        ctx.fillRect(x + laneWidth - 2, 0, 2, height);
        ctx.restore();
      }
    }

    // The waveform is an editing aid, so a playtest leaves it out. Its peaks
    // stay computed so leaving the playtest shows it again straight away.
    const overlay = propsRef.current.playtestMode ? null : overlayPeaksRef.current;
    if (overlay) {
      const half = playfieldWidth / 2;
      const cx = originX + half;
      const pad = 4;
      // Buckets are measured in audio time; the lane is drawn in map time.
      const bucketMs = overlay.bucketMs / (propsRef.current.timeScale ?? 1);
      const stride = Math.max(1, Math.round(3 / (bucketMs * ppms())));
      const strideMs = bucketMs * stride;
      const tA = yToTime(-pad);
      const tB = yToTime(height + pad);
      const lo = Math.max(0, Math.floor(Math.min(tA, tB) / strideMs));
      const hi = Math.min(
        Math.ceil(overlay.peaks.length / stride),
        Math.ceil(Math.max(tA, tB) / strideMs),
      );
      if (hi > lo) {
        ctx.save();
        const ys: number[] = [];
        const widths: number[] = [];
        for (let i = lo; i <= hi; i++) {
          const from = i * stride;
          const to = Math.min(overlay.peaks.length, from + stride);
          let amp = 0;
          for (let j = from; j < to; j++) {
            if (overlay.peaks[j] > amp) amp = overlay.peaks[j];
          }
          ys.push(timeToY(i * strideMs));
          widths.push(amp * (half - 2));
        }
        ctx.beginPath();
        ctx.moveTo(cx + widths[0], ys[0]);
        for (let i = 1; i < ys.length; i++) ctx.lineTo(cx + widths[i], ys[i]);
        for (let i = ys.length - 1; i >= 0; i--) {
          ctx.lineTo(cx - widths[i], ys[i]);
        }
        ctx.closePath();
        // 0% transparency is a strong 0.6 alpha; the 75% default is ~0.15.
        const clear =
          Math.max(0, Math.min(100, propsRef.current.waveformTransparency ?? 75)) / 100;
        ctx.fillStyle = `rgba(125,211,252,${(0.6 * (1 - clear)).toFixed(3)})`;
        ctx.fill();
        ctx.restore();
      }
    }

    const frame: PlayfieldFrame = {
      width,
      height,
      originX,
      playfieldWidth,
      up,
      timeToY,
      yToTime,
    };
    const edgeTimeA = yToTime(0);
    const edgeTimeB = yToTime(height);
    const topTime = Math.max(edgeTimeA, edgeTimeB);
    const bottomTime = Math.min(edgeTimeA, edgeTimeB);
    const viewportChannel = propsRef.current.viewportChannel;
    if (viewportChannel) publishEditorViewport(viewportChannel, bottomTime, topTime, ct);
    // A near-frozen SV region (0.01x) inflates the visible time window up to
    // 100x; skip grid lines rather than stroke thousands of them per frame.
    const gridOverload =
      svBlendRef.current > 0.001 &&
      topTime - bottomTime > (4 * height) / ppms();
    if (!propsRef.current.playtestMode && !gridOverload) {
      drawSnapGrid(
        ctx,
        frame,
        gridLinesInRange(bottomTime, topTime, timingPoints, view.snapDivisor),
        view.snapDivisor,
      );
    }

    if (!propsRef.current.playtestMode) {
      drawPlayfieldBounds(ctx, frame, t, {
        songEndMs: propsRef.current.songEndMs,
        trimStartMs: propsRef.current.trimStartMs,
        trimEndMs: propsRef.current.trimEndMs,
      });
    }

    const showTimingLines =
      !propsRef.current.playtestMode &&
      propsRef.current.showTimingLines !== false;

    if (showTimingLines) {
      drawTimingMarkers(ctx, frame, t, {
        timingPoints,
        previewTime,
        bookmarks: propsRef.current.bookmarks,
      });
    }

    // Bar lines, as a skin draws them during a run (BarlineHeight, ColourBarline).
    const barlines = propsRef.current.barlines;
    if (skin && stage && propsRef.current.playtestMode && barlines?.length) {
      const edgeA = yToTime(-16);
      const edgeB = yToTime(height + 16);
      const lo = Math.min(edgeA, edgeB);
      const hi = Math.max(edgeA, edgeB);
      let a = 0;
      let b = barlines.length;
      while (a < b) {
        const mid = (a + b) >> 1;
        if (barlines[mid] < lo) a = mid + 1;
        else b = mid;
      }
      for (let i = a; i < barlines.length && barlines[i] <= hi; i++) {
        skin.drawBarline(ctx, stage, timeToY(barlines[i]));
      }
    }

    if (receptorsOnRef.current) {
      const glowOn = propsRef.current.hitLight !== false;
      const currentTime = liveCurrentTime();
      const intensities = new Array<number>(keyCount).fill(0);
      const pressed = propsRef.current.playtestMode
        ? propsRef.current.pressedColumnsRef
        : null;
      if (pressed) {
        for (let c = 0; c < keyCount; c++)
          intensities[c] = pressed.current.has(c) ? 1 : 0;
      } else {
        const { list: sorted, maxDur } = sortedNotesRef.current;
        let i = firstNoteFrom(sorted, currentTime - maxDur - RECEPTOR_HIT_WINDOW);
        for (; i < sorted.length; i++) {
          const n = sorted[i];
          if (n.startTime > currentTime) break;
          const c = n.column;
          if (c < 0 || c >= keyCount) continue;
          const start = n.startTime;
          const end = n.endTime ?? n.startTime;
          let inten: number;
          if (currentTime >= start && currentTime <= end) {
            inten = 1;
          } else if (currentTime > end) {
            const d = currentTime - end;
            if (d > RECEPTOR_HIT_WINDOW) continue;
            inten = 1 - d / RECEPTOR_HIT_WINDOW;
          } else {
            continue;
          }
          if (inten > intensities[c]) intensities[c] = inten;
        }
      }
      const glow = (c: number) => {
        const column = stage?.columns[c];
        const x = column ? column.x : originX + c * laneWidth;
        const w = column ? column.width : laneWidth;
        drawReceptorGlow(ctx, x, phY, w, height, noteColor(c), intensities[c], up);
      };
      if (skin && stage) {
        skin.updatePressed(nowMs, (c) => intensities[c] > 0);
        // The skin's stage light, under the notes. A skin without one gets
        // the editor's glow if it is switched on; one with an empty image has
        // chosen to show nothing.
        if (skin.hasStageLight()) skin.drawStageLights(ctx, stage, nowMs);
        else if (glowOn) {
          for (let c = 0; c < keyCount; c++) if (intensities[c] > 0) glow(c);
        }
        if (skin.config.keysUnderNotes) skin.drawKeys(ctx, stage, nowMs);
      } else if (glowOn) {
        for (let c = 0; c < keyCount; c++) if (intensities[c] > 0) glow(c);
      }
    }

    const clipNotes = receptorsOnRef.current;
    const playtest = !!propsRef.current.playtestMode;
    const heldLnIdsRef = propsRef.current.heldLnIdsRef;
    const consumedIdsRef = propsRef.current.consumedIdsRef;
    const missWindowMs = propsRef.current.missWindowMs ?? 0;
    const defaultNoteHeight =
      NOTE_HEIGHT * (propsRef.current.noteHeightScale || 1);
    const move = moveDragRef.current;
    const resizing = dragRef.current?.resize ? dragRef.current : null;
    const laneSwapPending = laneSwapRef.current;
    const laneSwapStuck = laneSwapStuckRef.current;
    const tailHandles: { x: number; yEnd: number; grabbed: boolean }[] = [];
    // Columns holding a long note this frame, for the skin's hold lighting.
    const holdingColumns = new Array<boolean>(keyCount).fill(false);
    // Derive the cull margin through yToTime so it stays 256px wide even when
    // SV compresses or stretches time near the screen edges.
    const cullEdgeA = yToTime(-256);
    const cullEdgeB = yToTime(height + 256);
    const cullLo = Math.min(cullEdgeA, cullEdgeB);
    const cullHi = Math.max(cullEdgeA, cullEdgeB);

    const vanishTime = Math.min(
      liveCurrentTime(),
      propsRef.current.getCurrentTime(),
    );

    const paintNote = (original: ManiaNote) => {
      if (playtest && consumedIdsRef?.current.has(original.id)) return;
      const selected = selectedNoteIdsRef.current.has(original.id);
      // A long note whose tail is being dragged draws at its new length.
      const note =
        laneSwapPending?.preview.get(original.id) ??
        (resizing?.replace?.id === original.id
          ? { ...original, endTime: resizing.currentTime }
          : move && selected
            ? movedNoteRaw(original, move)
            : original);
      if (note.column < 0 || note.column >= keyCount) return;
      {
        const nA = note.startTime;
        const nB = note.endTime ?? note.startTime;
        const nMin = nA < nB ? nA : nB;
        const nMax = nA < nB ? nB : nA;
        if (nMax < cullLo || nMin > cullHi) return;
      }
      const isLN = note.endTime !== undefined && note.endTime > note.startTime;
      const held = playtest && isLN && !!heldLnIdsRef?.current.has(note.id);
      if (clipNotes && !playtest) {
        const goneAt = isLN ? note.endTime! : note.startTime;
        if (vanishTime > goneAt) return;
      }
      let alpha = 1;
      // Snap colours draw plain notes, since a skin's sprites carry their own.
      const bySnap = snapColours && !playtest;
      const noteArt = bySnap || !stage ? null : skin;
      const dropped = playtest && isLN && !!propsRef.current.droppedIdsRef?.current.has(note.id);
      if (playtest && !held) {
        // A long note can be grabbed again until its tail's window, so it
        // only fades from there.
        const lastChance = (isLN ? note.endTime! : note.startTime) + missWindowMs;
        const sinceMiss = liveCurrentTime() - lastChance;
        if (sinceMiss > 0) {
          alpha = 1 - sinceMiss / NOTE_FALLTHROUGH_FADE_MS;
          if (alpha <= 0) return;
        }
        // Dropped holds grey out as they pass, as in osu!mania. A skin's art
        // turns dark grey the way osu! tints it; the editor's own fades.
        if (dropped && !noteArt?.hasHoldArt(note.column)) {
          alpha *= 0.45;
        }
      }
      ctx.globalAlpha = alpha;
      const x = originX + note.column * laneWidth;
      const noteInKiai = !bySnap && kiaiAt(note.startTime, timingPoints);
      const color = bySnap
        ? noteSnapColour(noteSnapDivisor(note.startTime, timingPoints))
        : noteInKiai
          ? "#5bc0ff"
          : laneColor(note.column);

      if (selected) {
        const bounds = noteBounds(note, laneWidth, originX);
        if (bounds) {
          const pad = 2.5;
          const rx = bounds.x - pad;
          const ry = bounds.y - pad;
          const rw = bounds.w + pad * 2;
          const rh = bounds.h + pad * 2;
          const radius = Math.min(8, Math.max(5, rw / 6));

          ctx.save();
          ctx.fillStyle = "rgba(255,214,102,0.12)";
          roundRect(ctx, rx, ry, rw, rh, radius);
          ctx.fill();

          ctx.shadowColor = "rgba(255,201,74,0.5)";
          ctx.shadowBlur = 13;
          ctx.strokeStyle = "rgba(255,201,74,0.32)";
          ctx.lineWidth = 3;
          roundRect(ctx, rx, ry, rw, rh, radius);
          ctx.stroke();

          ctx.shadowBlur = 0;
          ctx.strokeStyle = "rgba(255,231,163,0.92)";
          ctx.lineWidth = 1.25;
          roundRect(ctx, rx, ry, rw, rh, radius);
          ctx.stroke();
          ctx.restore();
        }
      }

      // Notes a pending swap would move (blue), or that blocked one (red).
      const swapOutline = laneSwapPending?.displacedIds.has(original.id)
        ? "rgba(125,211,252,0.95)"
        : laneSwapStuck?.has(original.id)
          ? "rgba(248,113,113,0.95)"
          : null;
      if (swapOutline) {
        const bounds = noteBounds(note, laneWidth, originX);
        if (bounds) {
          const pad = 2.5;
          ctx.save();
          ctx.strokeStyle = swapOutline;
          ctx.lineWidth = 1.5;
          ctx.setLineDash([4, 3]);
          roundRect(
            ctx,
            bounds.x - pad,
            bounds.y - pad,
            bounds.w + pad * 2,
            bounds.h + pad * 2,
            Math.min(8, Math.max(5, (bounds.w + pad * 2) / 6)),
          );
          ctx.stroke();
          ctx.restore();
        }
      }

      if (note.endTime !== undefined && note.endTime > note.startTime) {
        const yStart = timeToY(note.startTime);
        const yEnd = timeToY(note.endTime);
        const pin = playtest ? held : clipNotes;
        const headY = pin
          ? up
            ? Math.max(yStart, phY)
            : Math.min(yStart, phY)
          : yStart;
        if (noteArt && stage && noteArt.hasHoldArt(note.column)) {
          if (held) holdingColumns[note.column] = true;
          noteArt.drawHold(
            ctx,
            stage,
            { column: note.column, headY, tailY: yEnd, holding: held, dimmed: dropped },
            nowMs,
          );
        } else {
          const headH = defaultNoteHeight;
          const top = up ? headY + headH / 2 : Math.min(yEnd, headY);
          const bottom = up ? Math.max(yEnd, headY) : headY - headH / 2;
          if (bottom > top) {
            const bodyW = (laneWidth - 8) * (propsRef.current.longNoteBodyScale || 1);
            ctx.fillStyle = noteInKiai
              ? "rgba(91,192,255,0.68)"
              : "rgba(154,160,173,0.68)";
            roundRect(ctx, x + laneWidth / 2 - bodyW / 2, top, bodyW, bottom - top, 5);
            ctx.fill();
            ctx.fillStyle = bySnap
              ? noteSnapColour(noteSnapDivisor(note.endTime, timingPoints))
              : noteInKiai
                ? "#5bc0ff"
                : "#9aa0ad";
            roundRect(ctx, x + 3, up ? yEnd : yEnd - defaultNoteHeight, laneWidth - 6, defaultNoteHeight, 4);
            ctx.fill();
          }
          ctx.fillStyle = color;
          roundRect(ctx, x + 3, up ? headY : headY - defaultNoteHeight, laneWidth - 6, defaultNoteHeight, 4);
          ctx.fill();
          if (hitsoundModeRef.current) {
            drawHitsoundLetters(
              ctx,
              note.hitSound,
              x + laneWidth / 2,
              up
                ? headY + defaultNoteHeight / 2
                : headY - defaultNoteHeight / 2,
            );
          }
        }
        // Marks where the hold logically ends, whatever the skin's tail
        // looks like (or doesn't): on hover, on selection and while resizing.
        // Drawn after every note, so the next note can't cover it.
        if (!playtest && !propsRef.current.readOnly) {
          const grabbed =
            resizing?.replace?.id === original.id ||
            hoverTailIdRef.current === original.id;
          if (grabbed || selected) tailHandles.push({ x, yEnd, grabbed });
        }
      } else {
        const y = timeToY(note.startTime);
        if (!(noteArt && stage && noteArt.drawNote(ctx, stage, note.column, y, nowMs))) {
          ctx.fillStyle = color;
          roundRect(ctx, x + 3, up ? y : y - defaultNoteHeight, laneWidth - 6, defaultNoteHeight, 4);
          ctx.fill();
          if (hitsoundModeRef.current) {
            drawHitsoundLetters(
              ctx,
              note.hitSound,
              x + laneWidth / 2,
              up ? y + defaultNoteHeight / 2 : y - defaultNoteHeight / 2,
            );
          }
        }
      }
      ctx.globalAlpha = 1;
    };

    const clipAtLine = clipNotes && !playtest;
    if (clipAtLine) {
      ctx.save();
      ctx.beginPath();
      if (up) ctx.rect(originX, phY, playfieldWidth, height - phY);
      else ctx.rect(originX, 0, playfieldWidth, phY);
      ctx.clip();
    }
    if (move) {
      for (const original of notes) paintNote(original);
    } else {
      const { list: sorted, maxDur } = sortedNotesRef.current;
      let i = firstNoteFrom(sorted, cullLo - maxDur);
      for (; i < sorted.length; i++) {
        const n = sorted[i];
        if (n.startTime > cullHi) break;
        paintNote(n);
      }
    }
    for (const handle of tailHandles) {
      drawTailHandle(ctx, handle.x, handle.yEnd, laneWidth, handle.grabbed);
    }
    if (clipAtLine) ctx.restore();

    // The end time a resize would give, just right of the stage.
    if (resizing?.replace && !playtest) {
      drawTailTimeLabel(
        ctx,
        originX + playfieldWidth + 8,
        timeToY(resizing.currentTime),
        `${Math.round(resizing.currentTime)} ms`,
      );
    }

    if (skin && stage) {
      skin.updateHolding(nowMs, (c) => holdingColumns[c] === true);
      // Keys cover the notes unless the skin asks otherwise (KeysUnderNotes).
      if (receptorsOnRef.current && !skin.config.keysUnderNotes) skin.drawKeys(ctx, stage, nowMs);
      if (playtest) {
        // Every hit since the last frame lights its column (LightingN): notes
        // and hold ends, which is when osu! plays it.
        const store = propsRef.current.playtestScore;
        if (store) {
          const results = store.getAllResults();
          if (results.length < lightingSeenRef.current) {
            lightingSeenRef.current = 0;
            skin.resetRuntime();
            skinHudRef.current?.reset();
          }
          for (let i = lightingSeenRef.current; i < results.length; i++) {
            const result = results[i];
            if (result.judgement !== "miss" && result.part !== "ln-head") {
              skin.triggerHit(result.column, nowMs);
            }
          }
          lightingSeenRef.current = results.length;
        }
        skin.drawLighting(ctx, stage, nowMs);
      }
      // The stage bottom sits over everything on the stage, notes included,
      // which is what lets skins use it as a lane cover. In the editor it
      // only shows with receptors on: with them off the editor shows what
      // the line has passed, and a cover would hide exactly that.
      if ((playtest || receptorsOnRef.current) && propsRef.current.skinLaneCover !== false) {
        skin.drawStageForeground(ctx, stage, nowMs);
      }

      // The skin's own HUD in osu! layout: hit bursts, combo, score and
      // health, where and how osu! draws them.
      const hud = skinHudRef.current;
      const store = propsRef.current.playtestScore;
      if (osuOn && hud && store) {
        const snapshot = store.getSnapshot();
        const anyHolding = holdingColumns.some(Boolean);
        hud.preview = propsRef.current.hudPreview === true;
        hud.update(nowMs, { state: snapshot, holding: anyHolding });
        const show = propsRef.current.osuHud;
        const placed = propsRef.current.skinHudPlacements ?? {};
        const stageOf = (c: number) => stage.columns[c]?.stage ?? 0;
        if (show?.health !== false) hud.drawHealth(ctx, stage);
        if (show?.judgement !== false) hud.drawJudgement(ctx, stage, nowMs, stageOf, placed.judgement);
        if (show?.combo !== false) hud.drawCombo(ctx, stage, nowMs, anyHolding, placed.combo);
        if (show?.score !== false) hud.drawScore(ctx, width, height, snapshot.accuracy, placed.accuracy);
        const boxes = propsRef.current.skinHudBoxesRef;
        if (boxes) {
          boxes.current = {
            combo: hud.comboBox(stage) ?? undefined,
            judgement: hud.judgementBox(stage, stageOf) ?? undefined,
            accuracy: hud.scoreBox(width, height, snapshot.accuracy) ?? undefined,
          };
        }
      } else if (propsRef.current.skinHudBoxesRef) {
        propsRef.current.skinHudBoxesRef.current = null;
      }
    }

    const clipPreview = clipDropPreviewRef.current;
    if (clipPreview && !propsRef.current.readOnly && !playtest) {
      ctx.save();
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 3]);
      for (const note of clipPreview.result.candidates) {
        const bounds = noteBounds(note, laneWidth, originX);
        if (!bounds || bounds.y > height || bounds.y + bounds.h < 0) continue;
        const accepted = clipPreview.acceptedIds.has(note.id);
        ctx.fillStyle = accepted ? "rgba(45,212,191,0.3)" : "rgba(248,113,113,0.3)";
        ctx.strokeStyle = accepted ? "#2dd4bf" : "#f87171";
        ctx.fillRect(bounds.x, bounds.y, bounds.w, bounds.h);
        ctx.strokeRect(bounds.x, bounds.y, bounds.w, bounds.h);
      }
      ctx.restore();
    }

    const drag = dragRef.current;
    if (drag && !drag.resize && !drag.noteOnly) {
      const x = originX + drag.column * laneWidth;
      const yStart = timeToY(drag.startTime);
      const yEnd = timeToY(drag.currentTime);
      const top = Math.min(yStart, yEnd);
      const bottom = Math.max(yStart, yEnd);
      const previewW = (laneWidth - 8) * (propsRef.current.longNoteBodyScale || 1);
      ctx.fillStyle = "rgba(154,160,173,0.48)";
      roundRect(ctx, x + laneWidth / 2 - previewW / 2, top, previewW, Math.max(bottom - top, 2), 5);
      ctx.fill();
    }

    if (
      mouseRef.current.inside &&
      !propsRef.current.readOnly &&
      !propsRef.current.playtestMode &&
      !draggedClipRef.current &&
      !moveDragRef.current &&
      !selectionDragRef.current &&
      !shiftActiveRef.current &&
      // On a long note's end handle the handle is the preview.
      !dragRef.current?.resize &&
      !hoverTailIdRef.current &&
      interactionModeRef.current !== "select"
    ) {
      const col = columnAtX(mouseRef.current.x);
      if (col >= 0) {
        // Sits on the lane and snap a click here would place on.
        const x = originX + col * laneWidth;
        const y = timeToY(
          snapTime(
            yToTime(mouseRef.current.y),
            timingPoints,
            propsRef.current.view.snapDivisor,
          ),
        );
        const ghostSkin = snapColours ? null : skin;
        if (!(ghostSkin && stage && ghostSkin.drawNote(ctx, stage, col, y, nowMs))) {
          ctx.fillStyle = noteColor(col);
          roundRect(ctx, x + 3, up ? y : y - defaultNoteHeight, laneWidth - 6, defaultNoteHeight, 4);
          ctx.fill();
        }
      }
    }

    const selection = selectionDragRef.current;
    if (selection) {
      const rect = selectionScreenRect(selection);
      const x0 = Math.max(SELECT_EDGE_INSET, rect.x);
      const y0 = Math.max(SELECT_EDGE_INSET, rect.y);
      const x1 = Math.min(width - SELECT_EDGE_INSET, rect.x + rect.w);
      const y1 = Math.min(height - SELECT_EDGE_INSET, rect.y + rect.h);
      const w = x1 - x0;
      const h = y1 - y0;
      if (w > 0 && h > 0) {
        ctx.fillStyle = "rgba(255,210,63,0.12)";
        ctx.fillRect(x0, y0, w, h);
        ctx.strokeStyle = "#ffd23f";
        ctx.lineWidth = 1.5;
        ctx.setLineDash([6, 4]);
        ctx.strokeRect(x0 + 0.5, y0 + 0.5, w, h);
        ctx.setLineDash([]);
      }
    }

    // The editor's judgement line. In osu! layout the skin draws its own
    // (StageHint, JudgementLine), and a second line would not be osu!'s.
    if (!osuOn) {
      ctx.strokeStyle = accentColour();
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(originX, phY);
      ctx.lineTo(originX + playfieldWidth, phY);
      ctx.stroke();
    }

    if (inKiai && !propsRef.current.zenMode) {
      const blink = 0.3 + 0.2 * (0.5 + 0.5 * Math.sin(performance.now() / 280));
      const alpha = Math.min(1, blink + beatFlash * 0.6);
      const x = originX + playfieldWidth + 10;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = accentColour();
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.font = `${12 + beatFlash * 6}px ${CANVAS_FONT_STACK}`;
      ctx.fillText("★", x, phY);
      ctx.font = `bold 13px ${CANVAS_FONT_STACK}`;
      ctx.fillText(t("editor.kiai"), x + 16, phY);
      ctx.font = `${12 + beatFlash * 6}px ${CANVAS_FONT_STACK}`;
      ctx.fillText("★", x + 52, phY);
      ctx.restore();
    }

    if (commentsRef.current?.draw(ctx, {
      width, height, left: originX, right: originX + playfieldWidth, timeToY, yToTime,
      clipboard: clipboardSizeRef.current,
    })) {
      dirtyRef.current = true;
    }

    const hud = fpsHudRef.current;
    if (hud.show) {
      const label = `${hud.fps.toFixed(0)} fps · ${hud.drawMs.toFixed(2)} ms draw · ${notes.length} notes`;
      ctx.font = `12px ${CANVAS_FONT_STACK}`;
      const tw = ctx.measureText(label).width;
      ctx.fillStyle = "rgba(0,0,0,0.6)";
      ctx.fillRect(6, 6, tw + 12, 20);
      ctx.fillStyle = "#7CFC00";
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(label, 12, 17);
    }

    ctx.restore();
  }, [
    columnAtX,
    laneColor,
    laneGeometry,
    liveCurrentTime,
    noteColor,
    noteBounds,
    osuStage,
    playheadY,
    ppms,
    selectionScreenRect,
    skinFor,
    skinStage,
    timeToY,
    yToTime,
  ]);

  useEffect(() => {
    let raf = 0;
    let stopped = false;
    const animating = () => {
      const p = propsRef.current;
      if (p.isPlaying) return true;
      if (p.laneFlash && performance.now() - p.laneFlash.at < LANE_FLASH_MS) return true;
      const video = videoRef.current;
      if (video && !video.paused && video.readyState >= 2) return true;
      const fadeStart = bgFadeStartRef.current;
      return (
        fadeStart > 0 &&
        performance.now() - fadeStart <
          BACKGROUND_FADE_DELAY_MS + BACKGROUND_FADE_MS
      );
    };
    const schedule = () => {
      if (!stopped && !raf) raf = requestAnimationFrame(loop);
    };
    const loop = (frameNow: number) => {
      raf = 0;
      const moving = updateSmoothMotion(frameNow);
      const hud = fpsHudRef.current;
      const animated = animating();
      if (dirtyRef.current || moving || hud.show || animated) {
        dirtyRef.current = false;
        if (hud.show) {
          const t0 = performance.now();
          draw();
          hud.drawMs = performance.now() - t0;
          hud.frames++;
          if (t0 - hud.windowStart >= 1000) {
            hud.fps = (hud.frames * 1000) / (t0 - hud.windowStart);
            hud.frames = 0;
            hud.windowStart = t0;
          }
        } else {
          draw();
        }
      }
      if (moving || hud.show || animated || dirtyRef.current) schedule();
    };
    scheduleFrameRef.current = schedule;
    schedule();
    return () => {
      stopped = true;
      scheduleFrameRef.current = () => {};
      cancelAnimationFrame(raf);
    };
  }, [draw, updateSmoothMotion]);

  useEffect(markDirty);

  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;

    const resize = (entries?: ResizeObserverEntry[]) => {
      // Layout dimensions stay in gameplay pixels when the HUD preview (or
      // a modal transition) scales the canvas visually.
      const rect = entries?.[0]?.contentRect;
      sizeRef.current = {
        width: rect?.width ?? wrap.clientWidth,
        height: rect?.height ?? wrap.clientHeight,
        dpr: renderScale(),
      };
      markDirty();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);
    return () => ro.disconnect();
  }, [markDirty, lowSpec]);

  // The background follows the pointer anywhere in the window, over panels,
  // menus and dialogs too, the way the main menu's does. It is heard on the
  // window before anything else, so nothing that stops a pointer event can
  // freeze it, and it stays put when the pointer leaves the window.
  useEffect(() => {
    if (reduceMotion()) return;

    const move = (e: PointerEvent) => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      if (w < 1 || h < 1) return;
      const reach = PARALLAX_PX * parallaxScale();
      const clamp = (v: number) => Math.max(-reach, Math.min(reach, v));
      const par = parallaxRef.current;
      const tx = clamp((e.clientX / w - 0.5) * 2 * reach);
      const ty = clamp((e.clientY / h - 0.5) * 2 * reach);
      if (tx === par.tx && ty === par.ty) return;
      par.tx = tx;
      par.ty = ty;
      markDirty();
    };
    window.addEventListener("pointermove", move, { passive: true, capture: true });
    return () => {
      window.removeEventListener("pointermove", move, { capture: true });
    };
  }, [markDirty]);

  const localPoint = (e: React.MouseEvent) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) * sizeRef.current.width / Math.max(1, rect.width),
      y: (e.clientY - rect.top) * sizeRef.current.height / Math.max(1, rect.height),
    };
  };

  const findNoteAt = (
    x: number,
    y: number,
    tolerance = 0,
    skipId?: string,
  ): ManiaNote | null => {
    const { notes, keyCount } = propsRef.current;
    const col = columnAtX(x);
    if (col < 0) return null;
    const { laneWidth, originX } = laneGeometry();
    let nearest: ManiaNote | null = null;
    let nearestDistance = Infinity;
    for (let i = notes.length - 1; i >= 0; i--) {
      const n = notes[i];
      if (n.column !== col || n.column >= keyCount || n.id === skipId) continue;
      const bounds = noteBounds(n, laneWidth, originX);
      if (
        bounds &&
        x >= bounds.x &&
        x <= bounds.x + bounds.w &&
        y >= bounds.y - tolerance &&
        y <= bounds.y + bounds.h + tolerance
      ) {
        const distance = Math.max(bounds.y - y, y - bounds.y - bounds.h, 0);
        if (distance === 0) return n;
        if (distance < nearestDistance) { nearest = n; nearestDistance = distance; }
      }
    }
    return nearest;
  };

  // The far end of a long note, which drags to lengthen or shorten it. The
  // zone is a few pixels around the logical end, plus the editor's own tail
  // cap where one is drawn. It never takes its size from a skin's tail
  // sprite, and reaches at most halfway down the body, so the rest of the
  // hold still grabs the whole note.
  const findTailAt = (x: number, y: number): ManiaNote | null => {
    const { notes, keyCount } = propsRef.current;
    const col = columnAtX(x);
    if (col < 0 || col >= keyCount) return null;
    const up = propsRef.current.upscroll === true;
    const touch = propsRef.current.mobile && touchSessionRef.current;
    const reach = tailReach(col);
    for (let i = notes.length - 1; i >= 0; i--) {
      const n = notes[i];
      if (n.column !== col || n.endTime === undefined || n.endTime <= n.startTime) {
        continue;
      }
      const yEnd = timeToY(n.endTime);
      const inward = Math.min(
        touch ? 18 : LN_TAIL_GRAB_PX,
        Math.abs(timeToY(n.startTime) - yEnd) / 2,
      );
      const outward = reach + (touch ? 12 : LN_TAIL_GRAB_PX / 2);
      const onTail = up
        ? y >= yEnd - inward && y <= yEnd + outward
        : y <= yEnd + inward && y >= yEnd - outward;
      if (onTail) return n;
    }
    return null;
  };

  // The long note a press or hover here grabs by its end. A note drawn right
  // under the pointer always comes first, so a neighbour's end handle never
  // takes a click meant for it. Hover and press both ask this, so the resize
  // cursor shows exactly where a drag resizes.
  const tailHandleAt = (x: number, y: number): ManiaNote | null => {
    const tail = findTailAt(x, y);
    if (!tail || findNoteAt(x, y, 0, tail.id)) return null;
    return tail;
  };

  const selectNotesInRect = (rect: CanvasRect) => {
    const { notes } = propsRef.current;
    const { laneWidth, originX } = laneGeometry();
    const next = new Set<string>();

    for (const note of notes) {
      const bounds = noteBounds(note, laneWidth, originX);
      if (bounds && rectIntersects(rect, bounds)) next.add(note.id);
    }

    setSelection(next);
  };

  const movedNoteRaw = (
    note: ManiaNote,
    move: Pick<MoveDragState, "colDelta" | "timeDelta">,
  ): ManiaNote => ({
    ...note,
    column: note.column + move.colDelta,
    startTime: note.startTime + move.timeDelta,
    endTime:
      note.endTime !== undefined ? note.endTime + move.timeDelta : undefined,
  });

  const movedNoteSnapped = (
    note: ManiaNote,
    move: Pick<MoveDragState, "colDelta" | "timeDelta" | "timeMoved">,
  ): ManiaNote => {
    const raw = movedNoteRaw(note, move);
    if (!move.timeMoved) return raw;
    const { timingPoints, view } = propsRef.current;
    const startTime = snapTime(raw.startTime, timingPoints, view.snapDivisor);
    let endTime =
      raw.endTime !== undefined
        ? snapTime(raw.endTime, timingPoints, view.snapDivisor)
        : undefined;
    if (endTime !== undefined && endTime <= startTime) {
      endTime = stepToSnap(startTime, timingPoints, view.snapDivisor, 1);
    }
    return {
      ...raw,
      startTime,
      endTime,
    };
  };

  const startSelectionAutoscroll = useCallback(() => {
    if (selectionAutoscrollRafRef.current) return;
    let last = performance.now();

    const tick = (now: number) => {
      const selection = selectionDragRef.current;
      if (!selection) {
        selectionAutoscrollTimeRef.current = null;
        selectionAutoscrollRafRef.current = 0;
        return;
      }

      const { height } = sizeRef.current;
      const phY = playheadY();
      const up = propsRef.current.upscroll === true;
      const y = selection.currentY;
      const rawY = selection.rawY;
      let dir: 1 | -1 | 0 = 0;
      let intensity = 0;

      if (!up) {
        if (rawY < SELECT_AUTOSCROLL_TOP_ZONE) {
          dir = 1;
          intensity = Math.min(
            1,
            (SELECT_AUTOSCROLL_TOP_ZONE - rawY) / SELECT_AUTOSCROLL_TOP_ZONE,
          );
        } else if (rawY > phY) {
          dir = -1;
          intensity = Math.min(1, (rawY - phY) / Math.max(1, height - phY));
        }
      } else {
        const futureEdge = height - SELECT_AUTOSCROLL_TOP_ZONE;
        if (rawY > futureEdge) {
          dir = 1;
          intensity = Math.min(
            1,
            (rawY - futureEdge) / SELECT_AUTOSCROLL_TOP_ZONE,
          );
        } else if (rawY < phY) {
          dir = -1;
          intensity = Math.min(1, (phY - rawY) / Math.max(1, phY));
        }
      }

      if (dir !== 0 && intensity > 0) {
        const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
        const pxPerSec =
          SELECT_AUTOSCROLL_MIN_PX_PER_SEC +
          (SELECT_AUTOSCROLL_MAX_PX_PER_SEC -
            SELECT_AUTOSCROLL_MIN_PX_PER_SEC) *
            intensity;
        const baseTime =
          selectionAutoscrollTimeRef.current ??
          liveCurrentTime();
        const nextTime = Math.max(
          0,
          baseTime + dir * (pxPerSec / ppms()) * dt,
        );
        selectionAutoscrollTimeRef.current = nextTime;
        selection.currentTime = nextTime + ((up ? -1 : 1) * (phY - y)) / ppms();
        propsRef.current.onSeek(nextTime);
      } else {
        selectionAutoscrollTimeRef.current = null;
      }

      last = now;
      selectionAutoscrollRafRef.current = requestAnimationFrame(tick);
    };

    selectionAutoscrollRafRef.current = requestAnimationFrame(tick);
  }, [liveCurrentTime, playheadY, ppms]);

  useEffect(
    () => () => {
      if (selectionAutoscrollRafRef.current) {
        cancelAnimationFrame(selectionAutoscrollRafRef.current);
        selectionAutoscrollRafRef.current = 0;
      }
    },
    [],
  );

  const onMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return;
    if (props.playtestMode) {
      e.preventDefault();
      return;
    }
    e.preventDefault();
    focusCanvas();
    laneSwapStuckRef.current = null;
    // A click away from the swap popover only closes it.
    if (laneSwapRef.current) {
      setLaneSwap(null);
      return;
    }
    const { x, y } = localPoint(e);
    if (props.readOnly && !(e.shiftKey || shiftActiveRef.current || (props.mobile && props.touchMode === "select"))) return;
    const hit = findNoteAt(x, y, props.mobile && touchSessionRef.current ? 14 : 0);
    const boxSelect = e.shiftKey || shiftActiveRef.current;
    const tail =
      boxSelect || e.ctrlKey || e.metaKey || props.readOnly
        ? null
        : tailHandleAt(x, y);
    if (
      boxSelect ||
      (interactionModeRef.current === "select" && !hit && !tail)
    ) {
      e.preventDefault();
      dragRef.current = null;
      selectionDragRef.current = {
        startX: x,
        startY: y,
        startTime: yToTime(y),
        currentX: x,
        currentY: y,
        currentTime: yToTime(y),
        rawY: y,
      };
      startSelectionAutoscroll();
      setSelection(new Set());
      return;
    }

    // Grabbing a long note's tail resizes it, in either mode.
    if (tail) {
      const { laneWidth, originX } = laneGeometry();
      const bounds = noteBounds(tail, laneWidth, originX);
      const onArt = !!bounds && y >= bounds.y && y <= bounds.y + bounds.h;
      const { timingPoints, view } = propsRef.current;
      dragRef.current = {
        column: tail.column,
        startTime: tail.startTime,
        currentTime: tail.endTime ?? tail.startTime,
        replace: tail,
        resize: true,
        placeOnClick:
          interactionModeRef.current !== "select" && !onArt
            ? snapTime(yToTime(y), timingPoints, view.snapDivisor)
            : undefined,
      };
      hoverTailIdRef.current = tail.id;
      setTailHover(true);
      return;
    }

    // The Note tool never grabs the note under the pointer: on a dense map
    // its art covers the snap above, which is where the click should land.
    const placingNote =
      interactionModeRef.current === "note" && !e.ctrlKey && !e.metaKey;
    if (hit && !placingNote) {
      if (
        interactionModeRef.current === "hold" &&
        !e.ctrlKey &&
        !e.metaKey
      ) {
        if (selectedNoteIdsRef.current.size) setSelection(new Set());
        const { timingPoints, view } = propsRef.current;
        const t = snapTime(hit.startTime, timingPoints, view.snapDivisor);
        dragRef.current = {
          column: hit.column,
          startTime: t,
          currentTime: t,
          replace: hit,
        };
        return;
      }
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        const ids = new Set(selectedNoteIdsRef.current);
        if (ids.has(hit.id)) ids.delete(hit.id);
        else ids.add(hit.id);
        setSelection(ids);
        return;
      }

      let ids = selectedNoteIdsRef.current;
      if (!ids.has(hit.id)) {
        ids = new Set([hit.id]);
        setSelection(ids);
      }
      const origin = propsRef.current.notes
        .filter((n) => ids.has(n.id))
        .map((n) => ({
          id: n.id,
          column: n.column,
          startTime: n.startTime,
          endTime: n.endTime,
          ...hitsoundOf(n),
        }));
      moveDragRef.current = {
        startX: x,
        startY: y,
        colDelta: 0,
        timeDelta: 0,
        moved: false,
        timeMoved: false,
        origin,
      };
      return;
    }

    if (selectedNoteIdsRef.current.size) setSelection(new Set());
    const col = columnAtX(x);
    if (col < 0) return;
    const { timingPoints, view } = propsRef.current;
    const t = snapTime(yToTime(y), timingPoints, view.snapDivisor);
    if (!inBounds(t)) return;
    dragRef.current = {
      column: col,
      startTime: t,
      currentTime: t,
      noteOnly: placingNote || undefined,
    };
  };

  // A new regular note with the hitsound and sample set picked for new notes.
  const newNoteAt = (column: number, startTime: number): ManiaNote => {
    const note: ManiaNote = { id: uid("n"), column, startTime };
    if (propsRef.current.currentHitSound)
      note.hitSound = propsRef.current.currentHitSound;
    if (propsRef.current.currentSampleSet)
      note.sampleSet = propsRef.current.currentSampleSet;
    return note;
  };

  const onMouseMove = (e: React.MouseEvent) => {
    if (props.playtestMode) return;
    const { x, y } = localPoint(e);
    mouseRef.current = { x, y, inside: true };
    const selection = selectionDragRef.current;
    if (selection) {
      const { width, height } = sizeRef.current;
      const cx = Math.max(SELECT_EDGE_INSET, Math.min(x, width - SELECT_EDGE_INSET));
      const cy = Math.max(SELECT_EDGE_INSET, Math.min(y, height - SELECT_EDGE_INSET));
      selection.currentX = cx;
      selection.currentY = cy;
      selection.rawY = y;
      selection.currentTime = yToTime(cy);
      return;
    }

    const move = moveDragRef.current;
    if (move) {
      const { keyCount } = propsRef.current;
      const { laneWidth } = laneGeometry();

      const rawDelta = yToTime(y) - yToTime(move.startY);
      if (move.timeMoved || Math.abs(y - move.startY) > 3) {
        move.timeMoved = true;
        move.timeDelta = rawDelta;
      } else {
        move.timeDelta = 0;
      }

      let colDelta = Math.round((x - move.startX) / laneWidth);
      const cols = move.origin.map((o) => o.column);
      const minCol = Math.min(...cols);
      const maxCol = Math.max(...cols);
      if (minCol + colDelta < 0) colDelta = -minCol;
      if (maxCol + colDelta > keyCount - 1) colDelta = keyCount - 1 - maxCol;
      move.colDelta = colDelta;

      if (Math.abs(x - move.startX) > 3 || Math.abs(y - move.startY) > 3) {
        move.moved = true;
      }
      return;
    }

    const drag = dragRef.current;
    if (drag) {
      const { timingPoints, view } = propsRef.current;
      const { lo, hi } = playableBounds(propsRef.current);
      const snapped = snapTime(yToTime(y), timingPoints, view.snapDivisor);
      drag.currentTime = Math.min(Math.max(snapped, lo), hi);
      if (drag.resize) {
        // Shortening stops a snap past the head, so the hold stays a hold.
        const shortest = stepToSnap(drag.startTime, timingPoints, view.snapDivisor, 1);
        drag.currentTime = Math.max(drag.currentTime, shortest);
      }
      return;
    }
    const hoverTail = propsRef.current.readOnly ? null : tailHandleAt(x, y);
    if (hoverTailIdRef.current !== (hoverTail?.id ?? null)) {
      hoverTailIdRef.current = hoverTail?.id ?? null;
      markDirty();
    }
    setTailHover(!!hoverTail);
  };

  const onMouseUp = (e: React.MouseEvent) => {
    if (e.button !== 0) return;
    if (props.playtestMode) {
      e.preventDefault();
      return;
    }

    const move = moveDragRef.current;
    if (move) {
      moveDragRef.current = null;
      if (
        move.moved &&
        (move.colDelta !== 0 || move.timeDelta !== 0 || move.timeMoved)
      ) {
        const updated = move.origin.map((o) => movedNoteSnapped(o, move));
        const escapes = updated.some((n, i) => {
          const from = move.origin[i];
          return (
            !inBounds(n.startTime, n.endTime ?? n.startTime) &&
            inBounds(from.startTime, from.endTime ?? from.startTime)
          );
        });
        const byId = new Map(updated.map((n) => [n.id, n]));
        const { notes } = propsRef.current;
        const nextNotes = notes.map((n) => byId.get(n.id) ?? n);
        if (!escapes && !hasNoteCollisions(nextNotes)) {
          propsRef.current.onMoveNotes(updated);
        } else if (!escapes) {
          // Landed on other notes sideways: offer to send them to the lane
          // the dragged notes came from.
          const swap = laneSwapFor(notes, updated, move.colDelta);
          if (swap?.kind === "swap") {
            const { x, y } = localPoint(e);
            setLaneSwap({
              base: notes,
              moved: updated,
              displaced: swap.displaced,
              preview: new Map(
                [...updated, ...swap.displaced].map((n) => [n.id, n]),
              ),
              displacedIds: new Set(swap.displaced.map((n) => n.id)),
              x,
              y,
            });
          } else if (swap?.kind === "blocked") {
            flashStuckNotes(swap.stuck);
            setClipboardStatus(t("editor.swapBlocked"));
          }
        }
      }
      return;
    }

    const selection = selectionDragRef.current;
    if (selection) {
      selectionDragRef.current = null;
      selectionAutoscrollTimeRef.current = null;
      selectNotesInRect(selectionScreenRect(selection));
      return;
    }

    const drag = dragRef.current;
    dragRef.current = null;
    if (!drag) return;

    if (drag.resize && drag.replace) {
      const original = drag.replace;
      if (drag.currentTime === original.endTime) {
        // A click, not a drag, just past the end: place a note there, as a
        // click a little further out would.
        const time = drag.placeOnClick;
        if (time === undefined || !inBounds(time)) return;
        const note = newNoteAt(drag.column, time);
        if (placementFor(note, propsRef.current.notes).kind !== "blocked") {
          props.onPlaceNote(note);
        }
        return;
      }
      const resized: ManiaNote = { ...original, endTime: drag.currentTime };
      const escapes =
        !inBounds(resized.startTime, drag.currentTime) &&
        inBounds(original.startTime, original.endTime);
      const others = propsRef.current.notes.filter((n) => n.id !== original.id);
      if (escapes || !withoutNoteCollisions([resized], others).length) return;
      propsRef.current.onMoveNotes([resized]);
      return;
    }

    if (drag.noteOnly) {
      // Only into an empty spot: a note already starting here, or a long
      // note running through, is left as it is.
      const note = newNoteAt(drag.column, drag.currentTime);
      if (!inBounds(note.startTime)) return;
      if (placementFor(note, propsRef.current.notes).kind !== "add") return;
      props.onPlaceNote(note);
      return;
    }

    const start = Math.min(drag.startTime, drag.currentTime);
    const end = Math.max(drag.startTime, drag.currentTime);
    const id = drag.replace?.id ?? uid("n");
    const hs: Partial<ManiaNote> = drag.replace ? hitsoundOf(drag.replace) : {};
    if (!drag.replace && propsRef.current.currentHitSound)
      hs.hitSound = propsRef.current.currentHitSound;
    if (!drag.replace && propsRef.current.currentSampleSet)
      hs.sampleSet = propsRef.current.currentSampleSet;

    const note: ManiaNote =
      end - start <= 0
        ? { id, column: drag.column, startTime: start, ...hs }
        : {
            id,
            column: drag.column,
            startTime: start,
            endTime: end,
            ...hs,
          };
    if (!inBounds(start, end)) return;
    if (drag.replace) {
      const others = propsRef.current.notes.filter(
        (candidate) => candidate.id !== drag.replace?.id,
      );
      if (!withoutNoteCollisions([note], others).length) return;
      propsRef.current.onMoveNotes([note]);
      return;
    }
    // A new note may take the place of one starting at the same moment.
    if (placementFor(note, propsRef.current.notes).kind === "blocked") return;
    props.onPlaceNote(note);
  };

  const onMouseLeave = () => {
    mouseRef.current.inside = false;
    setTailHover(false);
    hoverTailIdRef.current = null;
    dragRef.current = null;
    moveDragRef.current = null;
    if (!boxSelectCapturedRef.current) {
      selectionDragRef.current = null;
      selectionAutoscrollTimeRef.current = null;
    }
  };

  const onContextMenu = (e: React.MouseEvent) => {
    if (e.target !== canvasRef.current) return;
    e.preventDefault();
    if (props.playtestMode || props.readOnly) return;
    const { x, y } = localPoint(e);
    const note = findNoteAt(x, y);
    if (!note) return;

    if (selectedNoteIdsRef.current.has(note.id)) {
      deleteSelection();
    } else {
      propsRef.current.onDeleteNote(note.id);
    }
  };

  const averagePointerY = (pts: Map<number, { x: number; y: number }>) => {
    let sum = 0;
    for (const p of pts.values()) sum += p.y;
    return pts.size ? sum / pts.size : 0;
  };
  const pointerDistance = (pts: Map<number, { x: number; y: number }>) => {
    const [a, b] = [...pts.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  };

  const onPointerDown = (e: React.PointerEvent) => {
    markDirty();
    if (e.pointerType === "mouse") {
      onMouseDown(e);
      if (selectionDragRef.current) {
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
          boxSelectCapturedRef.current = true;
        } catch {
        }
      }
      return;
    }
    // A finger plays the lane it lands on, on phones and on tablets in the
    // desktop layout alike; there may be no keyboard to play with.
    if (props.playtestMode) {
      e.preventDefault();
      const column = columnAtX(localPoint(e).x);
      if (column >= 0) { e.currentTarget.setPointerCapture(e.pointerId); props.onPlaytestTouchPress?.(e.pointerId, column, e.timeStamp); }
      return;
    }
    e.preventDefault();
    const pts = activePointersRef.current;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
    }
    if (pts.size >= 2) {
      touchSessionRef.current = true;
      touchTapRef.current = null;
      dragRef.current = null;
      moveDragRef.current = null;
      selectionDragRef.current = null;
      scrubRef.current = {
        time: propsRef.current.getCurrentTime(),
        lastMidY: averagePointerY(pts),
        distance: pointerDistance(pts),
        speed: propsRef.current.view.scrollSpeed,
      };
      return;
    }
    if (props.mobile) {
      touchSessionRef.current = true;
      touchTapRef.current = { x: e.clientX, y: e.clientY };
      if (props.touchMode === "move" || !props.touchMode) {
        scrubRef.current = { time: propsRef.current.getCurrentTime(), lastMidY: e.clientY };
        return;
      }
      const { x, y } = localPoint(e);
      const hit = findNoteAt(x, y, 14);
      if (props.touchMode === "erase") {
        if (hit && !props.readOnly) touchTapRef.current.erase = hit.id;
        return;
      }
      interactionModeRef.current = props.touchMode === "select" ? "select" : "hold";
      if (props.touchMode === "select" && hit) {
        const ids = new Set(selectedNoteIdsRef.current);
        if (ids.has(hit.id)) touchTapRef.current.toggle = hit.id;
        else { ids.add(hit.id); setSelection(ids); }
      }
    }
    onMouseDown(e);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    markDirty();
    if (props.playtestMode && e.pointerType !== "mouse") {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        const column = columnAtX(localPoint(e).x);
        if (column >= 0) props.onPlaytestTouchPress?.(e.pointerId, column, e.timeStamp);
        else props.onPlaytestTouchRelease?.(e.pointerId, e.timeStamp);
      }
      return;
    }
    if (e.pointerType === "mouse") {
      onMouseMove(e);
      return;
    }
    const pts = activePointersRef.current;
    if (pts.has(e.pointerId)) pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const scrub = scrubRef.current;
    if (scrub && pts.size > 0) {
      if (props.mobile && pts.size >= 2 && scrub.distance && scrub.speed) {
        const speed = Math.round(Math.max(MIN_SCROLL_SPEED, Math.min(MAX_SCROLL_SPEED, scrub.speed * pointerDistance(pts) / scrub.distance)));
        if (speed !== propsRef.current.view.scrollSpeed) propsRef.current.onView({ ...propsRef.current.view, scrollSpeed: speed });
      }
      const midY = averagePointerY(pts);
      const dy = midY - scrub.lastMidY;
      scrub.lastMidY = midY;
      // Deliberately time-domain (ignores SV warp) so scrub speed is steady.
      const msPerPx = -scrollDir() / ppms();
      scrub.time = Math.max(0, scrub.time - msPerPx * dy);
      scheduleInteractiveSeek(scrub.time, "scrub");
      return;
    }
    if (props.mobile && (props.touchMode === "erase" || (touchTapRef.current && Math.hypot(e.clientX - touchTapRef.current.x, e.clientY - touchTapRef.current.y) < 8))) return;
    onMouseMove(e);
  };

  const onPointerUp = (e: React.PointerEvent) => {
    markDirty();
    if (props.playtestMode && e.pointerType !== "mouse") { props.onPlaytestTouchRelease?.(e.pointerId, e.timeStamp); return; }
    if (e.pointerType === "mouse") {
      if (boxSelectCapturedRef.current) {
        boxSelectCapturedRef.current = false;
        try {
          e.currentTarget.releasePointerCapture(e.pointerId);
        } catch {
        }
      }
      onMouseUp(e);
      return;
    }
    const pts = activePointersRef.current;
    pts.delete(e.pointerId);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
    }
    if (scrubRef.current) {
      if (pts.size === 0) {
        flushInteractiveSeek();
        scrubRef.current = null;
        touchSessionRef.current = false;
      } else {
        scrubRef.current.lastMidY = averagePointerY(pts);
        scrubRef.current.distance = pts.size >= 2 ? pointerDistance(pts) : undefined;
        scrubRef.current.speed = propsRef.current.view.scrollSpeed;
      }
      return;
    }
    if (props.mobile && touchTapRef.current) {
      const tap = touchTapRef.current;
      // Apply the release position even if the browser coalesced the last
      // move: a quick drag still places a hold or moves the selection.
      if (Math.hypot(e.clientX - tap.x, e.clientY - tap.y) >= 8) onMouseMove(e);
      touchTapRef.current = null;
      if (Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 8) {
        if (tap.erase && !props.readOnly) propsRef.current.onDeleteNote(tap.erase);
        if (tap.toggle) { const ids = new Set(selectedNoteIdsRef.current); ids.delete(tap.toggle); setSelection(ids); }
      }
      if (props.touchMode === "erase") { touchSessionRef.current = false; return; }
    }
    touchSessionRef.current = false;
    onMouseUp(e);
  };

  const onPointerCancel = (e: React.PointerEvent) => {
    markDirty();
    if (props.playtestMode && e.pointerType !== "mouse") { props.onPlaytestTouchRelease?.(e.pointerId, e.timeStamp); return; }
    if (e.pointerType === "mouse") {
      if (boxSelectCapturedRef.current) {
        boxSelectCapturedRef.current = false;
        selectionDragRef.current = null;
        selectionAutoscrollTimeRef.current = null;
      }
      return;
    }
    activePointersRef.current.delete(e.pointerId);
    if (scrubRef.current) flushInteractiveSeek();
    scrubRef.current = null;
    touchTapRef.current = null;
    touchSessionRef.current = false;
    dragRef.current = null;
    moveDragRef.current = null;
    selectionDragRef.current = null;
    if (activePointersRef.current.size === 0) onMouseLeave();
  };

  const onPointerLeave = (e: React.PointerEvent) => {
    markDirty();
    if (e.pointerType === "mouse") onMouseLeave();
  };

  const onWheel = (e: WheelEvent) => {
    if (props.playtestMode) {
      e.preventDefault();
      return;
    }
    if (e.altKey) {
      e.preventDefault();
      return;
    }
    // Before anything reads the delta: Firefox reports a wheel in lines only
    // to a page that asks for the mode first.
    const input = wheelInput(e);
    // A trackpad pinch arrives as Ctrl+wheel without Ctrl held: it zooms the
    // timeline, the way a pinch zooms everywhere else on a laptop.
    if (e.ctrlKey && !e.metaKey && !ctrlHeldRef.current) {
      e.preventDefault();
      const steps = pinchStepperRef.current.take(
        { ...input, deltaMode: 0, wheelDeltaY: undefined },
        PINCH_STEP_PX,
      );
      if (!steps) return;
      const { view } = propsRef.current;
      const scrollSpeed = timelineZoomFromWheel(view.scrollSpeed, steps, Math.abs(steps));
      if (scrollSpeed !== view.scrollSpeed) propsRef.current.onView({ ...view, scrollSpeed });
      return;
    }
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      const steps = snapStepperRef.current.take(input, SNAP_WHEEL_STEP_PX);
      if (!steps) return;
      const { view } = propsRef.current;
      const currentIndex = SNAP_OPTIONS.indexOf(view.snapDivisor);
      const nextIndex = Math.min(
        SNAP_OPTIONS.length - 1,
        Math.max(0, currentIndex - steps),
      );
      if (nextIndex !== currentIndex) {
        propsRef.current.onView({
          ...view,
          snapDivisor: SNAP_OPTIONS[nextIndex],
        });
      }
      return;
    }

    // The playfield takes the scroll, so it never goes on to the page.
    e.preventDefault();
    const { timingPoints, view } = propsRef.current;
    const currentTime =
      pendingInteractiveSeekRef.current?.time ??
      propsRef.current.getCurrentTime();
    // A wheel notch is one snap. A trackpad pays out a snap for every snap's
    // height the fingers travel, so the chart follows them at any zoom and
    // snap instead of running a snap per event to the end of the map.
    const notched = isNotchedWheel(input);
    const snapPx = snapIntervalAt(currentTime, timingPoints, view.snapDivisor) * ppms();
    const steps = scrollStepperRef.current.take(
      input,
      Number.isFinite(snapPx) ? Math.max(MIN_TRACKPAD_SNAP_PX, snapPx) : MIN_TRACKPAD_SNAP_PX,
    );
    if (!steps) return;
    const dir: 1 | -1 = steps < 0 ? -1 : 1;
    let target = currentTime;
    for (let i = 0; i < Math.min(Math.abs(steps), MAX_WHEEL_SNAPS); i++) {
      target = stepToSnap(target, timingPoints, view.snapDivisor, dir);
    }
    // While playing, playback keeps advancing between reading the time and the
    // seek landing, so a single notch's snap gets overtaken and scrolling feels
    // stuck. Step an extra snap in the scroll direction to compensate - for both
    // directions, so forward and backward scrolling both work during playback.
    if (notched && propsRef.current.isPlaying) {
      target = stepToSnap(target, timingPoints, view.snapDivisor, dir);
    }
    scheduleInteractiveSeek(target, "smooth");
  };
  // Listened to natively, as React's onWheel is passive and its cancels do
  // nothing: a scroll the playfield used would carry on and, on a Mac
  // trackpad, bounce the whole window or swipe it back a page.
  const onWheelRef = useRef(onWheel);
  onWheelRef.current = onWheel;
  const handleWheel = useCallback((e: WheelEvent) => onWheelRef.current(e), []);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.addEventListener("wheel", handleWheel, { passive: false });
    return () => canvas.removeEventListener("wheel", handleWheel);
  }, [handleWheel]);

  const onClipDragStart = (e: React.DragEvent<HTMLElement>, clip: Clip) => {
    if (propsRef.current.readOnly || propsRef.current.playtestMode || !clip.notes.length) {
      e.preventDefault();
      return;
    }
    if (!positionPatternForDrop(clip.notes, 0, propsRef.current.keyCount)) {
      e.preventDefault();
      setClipboardStatus(t("editor.patternTooWide"));
      return;
    }
    e.stopPropagation();
    e.dataTransfer.setData(NOTE_CLIP_DRAG_TYPE, clip.id);
    e.dataTransfer.effectAllowed = "copy";
    // The playfield draws its own drop preview, so skip the browser's ghost.
    if (EMPTY_DRAG_IMAGE) e.dataTransfer.setDragImage(EMPTY_DRAG_IMAGE, 0, 0);
    draggedClipRef.current = clip;
    clipDropPreviewRef.current = null;
    dragRef.current = null;
    moveDragRef.current = null;
    selectionDragRef.current = null;
    mouseRef.current.inside = false;
    setClipboardStatus(t("editor.dropHint"));
    markDirty();
  };

  const clipDropAt = (x: number, y: number): ClipDropPreview | null => {
    const clip = draggedClipRef.current;
    const p = propsRef.current;
    const column = columnAtX(x);
    if (!clip || p.readOnly || p.playtestMode || column < 0 || y < 0 || y > sizeRef.current.height) {
      return null;
    }
    const base = snapTime(yToTime(y), p.timingPoints, p.view.snapDivisor);
    const { lo, hi } = playableBounds(p);
    const cached = clipDropPreviewRef.current;
    if (
      cached && cached.clip === clip && cached.column === column &&
      cached.base === base && cached.notes === p.notes &&
      cached.timingPoints === p.timingPoints && cached.keyCount === p.keyCount &&
      cached.snapDivisor === p.view.snapDivisor && cached.lo === lo && cached.hi === hi
    ) return cached;
    const pattern = positionPatternForDrop(clip.notes, column, p.keyCount);
    if (!pattern) return null;
    const result = prepareNotePaste(
      pattern, base, p.keyCount, p.timingPoints, p.view.snapDivisor, p.notes, { lo, hi },
    );
    return {
      clip, column, base, notes: p.notes, timingPoints: p.timingPoints,
      keyCount: p.keyCount, snapDivisor: p.view.snapDivisor, lo, hi, result,
      acceptedIds: new Set(result.notes.map((n) => n.id)),
    };
  };

  const onClipDragOver = (e: React.DragEvent<HTMLCanvasElement>) => {
    if (!e.dataTransfer.types.includes(NOTE_CLIP_DRAG_TYPE)) return;
    e.preventDefault();
    e.stopPropagation();
    const { x, y } = localPoint(e);
    const preview = clipDropAt(x, y);
    e.dataTransfer.dropEffect = preview?.result.notes.length ? "copy" : "none";
    if (preview !== clipDropPreviewRef.current) {
      clipDropPreviewRef.current = preview;
      markDirty();
    }
  };

  const onClipDragLeave = (e: React.DragEvent<HTMLCanvasElement>) => {
    if (!e.dataTransfer.types.includes(NOTE_CLIP_DRAG_TYPE)) return;
    e.stopPropagation();
    clipDropPreviewRef.current = null;
    markDirty();
  };

  const onClipDrop = (e: React.DragEvent<HTMLCanvasElement>) => {
    if (!e.dataTransfer.types.includes(NOTE_CLIP_DRAG_TYPE)) return;
    e.preventDefault();
    e.stopPropagation();
    const clip = draggedClipRef.current;
    if (!clip || e.dataTransfer.getData(NOTE_CLIP_DRAG_TYPE) !== clip.id) {
      clearClipDrag();
      return;
    }
    const { x, y } = localPoint(e);
    const preview = clipDropAt(x, y);
    clearClipDrag();
    if (!preview) return;
    setClipboardStatus(preview.result.message);
    if (!preview.result.notes.length) return;
    selectClip(clip.id);
    propsRef.current.onAddNotes(preview.result.notes);
    setSelection(new Set(preview.result.notes.map((n) => n.id)));
    focusCanvas();
  };

  const selectedNotes =
    selectionCount > 0
      ? props.notes.filter((n) => selectedNoteIdsRef.current.has(n.id))
      : [];
  /** Moves a note to times typed in the inspector, under the same rules as dragging. */
  const retimeNote = (updated: ManiaNote): boolean => {
    if (propsRef.current.readOnly) return false;
    if (!inBounds(updated.startTime, updated.endTime ?? updated.startTime)) return false;
    const others = propsRef.current.notes.filter((n) => n.id !== updated.id);
    if (!withoutNoteCollisions([updated], others).length) return false;
    propsRef.current.onMoveNotes([updated]);
    return true;
  };
  const toolbarHasAddition = (bit: number) =>
    selectedNotes.length > 0
      ? selectedNotes.every((n) => ((n.hitSound ?? 0) & bit) !== 0)
      : (props.currentHitSound & bit) !== 0;
  const toolbarSampleSet =
    selectedNotes.length > 0
      ? selectedNotes.every(
          (n) => (n.sampleSet ?? 0) === (selectedNotes[0].sampleSet ?? 0),
        )
        ? selectedNotes[0].sampleSet ?? 0
        : -1
      : props.currentSampleSet;

  useImperativeHandle(props.controlsRef, () => ({
    openPanel: (panel) => { setMobilePanel(panel); if (panel === "hitsounds") setHitsoundMode(true); },
    selectAll: () => setSelection(new Set(propsRef.current.notes.map(n => n.id))),
    clearSelection: () => setSelection(new Set()),
    copy: () => { copySelection(); }, cut: cutSelection, paste, delete: deleteSelection,
    goToTimestamp: goToOsuTimestamp,
  }));
  const closeMobilePanel = () => { if (mobilePanel === "hitsounds") setHitsoundMode(false); setMobilePanel(null); };

  // The tool switch and the receptors hint float in a playfield corner; the
  // app places them (Arrange panels), or they stack top left on their own.
  // A read-only editor is an embedded view (a reference difficulty, or the
  // skin dialog's preview) where there is nothing to switch between.
  const toolsAvailable = !props.mobile && !props.playtestMode && !props.readOnly;
  const toolSwitch = (
    <div className="float-chip flex select-none items-center gap-0.5 p-0.5 text-xs">
      {(["note", "hold", "select"] as const).map((mode) => (
        <button
          key={mode}
          type="button"
          aria-pressed={interactionMode === mode}
          onClick={() => setInteractionMode(mode)}
          className={`h-6 rounded-md px-2.5 font-medium capitalize transition ${
            interactionMode === mode
              ? "bg-white/[0.11] text-slate-50"
              : "text-slate-400 hover:bg-white/[0.05] hover:text-slate-200"
          }`}
          title={t(TOOL_LABELS[mode].title)}
        >
          {t(TOOL_LABELS[mode].label)}
        </button>
      ))}
      <kbd className="keycap mx-1 !h-4 !min-w-4 !px-1 !text-[9px] !text-slate-500">Q</kbd>
    </div>
  );
  const receptorsAvailable = !props.hideHints && !props.playtestMode && !props.zenMode;
  const receptorsHint = (
    <div className="float-chip pointer-events-none flex h-7 select-none items-center gap-2 px-2.5 text-xs text-slate-300">
      <ToggleCircleIcon
        on={receptorsOn}
        className={`h-3.5 w-3.5 shrink-0 transition-colors duration-200 ${receptorsOn ? "text-slate-200" : "text-slate-500"}`}
      />
      {receptorsOn ? t("editor.receptorsOn") : t("editor.receptorsOff")}
    </div>
  );

  return (
    <div
      ref={wrapRef}
      className="relative h-full w-full overflow-hidden"
      onContextMenu={onContextMenu}
    >
      <canvas
        ref={canvasRef}
        data-playfield-canvas={props.playfieldBoundsRef ? "" : undefined}
        tabIndex={props.keyboardShortcuts === false ? -1 : 0}
        aria-label={t("editor.ariaLabel")}
        className={`block h-full w-full touch-none ${
          props.playtestMode
            ? "cursor-default"
            : tailHover
              ? "cursor-ns-resize"
              : interactionMode === "select"
                ? "cursor-default"
                : "cursor-crosshair"
        }`}
        onBlur={(e) => {
          delete e.currentTarget.dataset.pointerFocus;
        }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
        onLostPointerCapture={e => {
          if (props.playtestMode && e.pointerType !== "mouse") props.onPlaytestTouchRelease?.(e.pointerId, e.timeStamp);
          else if (activePointersRef.current.has(e.pointerId)) onPointerCancel(e);
        }}
        onPointerLeave={onPointerLeave}
        onDragOver={onClipDragOver}
        onDragLeave={onClipDragLeave}
        onDrop={onClipDrop}
      />
      {laneSwap && (
        <div
          ref={laneSwapBoxRef}
          role="dialog"
          aria-label={t("editor.swapTitle")}
          className="float-chip absolute z-30 flex w-max select-none items-center gap-1 p-1 text-xs text-slate-200"
        >
          <span className="px-1.5 text-sky-200">
            {t("editor.swapInTheWay", { count: laneSwap.displaced.length })}
          </span>
          <button
            type="button"
            onClick={() => {
              confirmLaneSwap();
              focusCanvas();
            }}
            title={t("editor.swapTitle")}
            className="h-6 rounded-md bg-sky-400/[0.14] px-2.5 font-medium text-sky-100 ring-1 ring-inset ring-sky-300/40 transition hover:bg-sky-400/[0.24]"
          >
            {t("editor.swap")}
          </button>
          <button
            type="button"
            onClick={() => {
              setLaneSwap(null);
              focusCanvas();
            }}
            className="h-6 rounded-md px-2.5 text-slate-400 transition hover:bg-white/[0.07] hover:text-slate-200"
          >
            {t("common.cancel")}
          </button>
          <kbd className="keycap mx-1 !h-4 !px-1 !text-[9px] !text-slate-500">Enter</kbd>
        </div>
      )}
      {patternImage && <PatternImageModal info={patternImage} onClose={() => { setPatternImage(null); canvasRef.current?.focus(); }} />}
      {showCommentOverlay && props.comments && props.onOpenComment && (
        <EditorComments ref={commentsRef} comments={props.comments} ownerId={props.commentOwnerId ?? null} onOpen={props.onOpenComment}
          onTimestamp={stamp => goToOsuTimestamp(stamp, "smooth")} onWheel={handleWheel} onInvalidate={markDirty} />
      )}
      {!props.playtestMode && !props.zenMode && props.onOpenDifficultyComments && (
        <button type="button" onClick={props.onOpenDifficultyComments}
          className="float-chip absolute right-3 top-[calc(0.75rem+var(--hud-top-right,0px))] z-20 flex h-7 items-center gap-2 px-2.5 text-xs text-slate-300 transition-colors hover:bg-ink-600 hover:text-slate-50"
          title={t("comments.viewDifficulty")} aria-label={t("comments.viewDifficulty")}>
          <CommentIcon className="h-3.5 w-3.5" />
          {t("comments.thisDifficulty")}
          <span className="text-2xs text-slate-500">{props.comments?.length ?? 0}</span>
        </button>
      )}
      {!props.playtestMode && clipboardStatus && (
        <div role="status" className="pointer-events-none absolute bottom-14 left-3 right-3 z-20 mx-auto w-fit max-w-md rounded-md border border-ink-600 bg-ink-900/95 px-3 py-2 text-xs text-slate-200 shadow-lg">
          {clipboardStatus}
        </div>
      )}
      {!props.hideHints && !props.playtestMode && (
        <div
          className={`pointer-events-none absolute right-3 select-none rounded-md border border-yellow-300/40 bg-yellow-500/15 px-3 py-1.5 text-xs font-medium text-yellow-100 shadow-lg transition-[opacity,transform] duration-150 ${!props.zenMode && props.onOpenDifficultyComments ? "top-[calc(2.75rem+var(--hud-top-right,0px))]" : "top-[calc(0.75rem+var(--hud-top-right,0px))]"} ${
            shiftActive
              ? "translate-y-0 opacity-100"
              : "-translate-y-2 opacity-0"
          }`}
        >
          {t("editor.multiSelect")}
        </div>
      )}

      {props.renderCorner ? (
        <>
          {props.renderCorner("receptors", receptorsHint, receptorsAvailable)}
          {props.renderCorner("tools", toolSwitch, toolsAvailable)}
        </>
      ) : (
        <>
          {/* Zen mode drops the receptors hint, so the switch moves up into its place. */}
          {toolsAvailable && (
            <div
              className={`absolute left-3 z-20 transition-[top] duration-150 ${
                props.zenMode ? "top-3" : "top-11"
              }`}
            >
              {toolSwitch}
            </div>
          )}
          {!props.hideHints && !props.playtestMode && (
            <div
              aria-hidden={props.zenMode || undefined}
              className={`pointer-events-none absolute left-3 top-3 transition-[opacity,transform] duration-150 ${
                props.zenMode ? "-translate-y-1 opacity-0" : ""
              }`}
            >
              {receptorsHint}
            </div>
          )}
        </>
      )}

      <EditorPanel mobile={props.mobile} open={mobilePanel === "selection"} title={t("mobile.selectionActions")} onClose={closeMobilePanel}>
      {selectionCount > 0 && !props.playtestMode && (
        <div className="selection-actions float-chip absolute left-1/2 top-3 z-20 flex w-max max-w-[calc(100%-1.5rem)] -translate-x-1/2 select-none flex-wrap items-center justify-center gap-0.5 p-0.5 text-xs text-slate-200">
          <RollingInText
            text={t("editor.selected", { count: selectionCount })}
            value={selectionCount}
            className="px-2 font-medium tabular-nums text-yellow-200"
          />
          <span className="mx-0.5 h-4 w-px bg-white/[0.08]" />
          <SelectionActionButton
            label={t("common.copy")}
            title={t("editor.copySelection")}
            sound="none"
            onClick={copySelection}
          />
          <SelectionActionButton label={props.mobile ? t("patternImage.title") : t("editor.image")} title={t("editor.copyImage")} onClick={openPatternImage} />
          <SelectionActionButton
            label={props.mobile ? t("editor.moveLeft").replace(/\s*[(（][^()（）]*[)）]\s*$/, "") : "←"}
            title={t("editor.moveLeft")}
            onClick={() => nudgeSelection("left")}
          />
          <SelectionActionButton
            label={props.mobile ? t("editor.moveEarlier").replace(/\s*[(（][^()（）]*[)）]\s*$/, "") : "−t"}
            title={t("editor.moveEarlier")}
            onClick={() => nudgeSelection("earlier")}
          />
          <SelectionActionButton
            label={props.mobile ? t("editor.moveLater").replace(/\s*[(（][^()（）]*[)）]\s*$/, "") : "+t"}
            title={t("editor.moveLater")}
            onClick={() => nudgeSelection("later")}
          />
          <SelectionActionButton
            label={props.mobile ? t("editor.moveRight").replace(/\s*[(（][^()（）]*[)）]\s*$/, "") : "→"}
            title={t("editor.moveRight")}
            onClick={() => nudgeSelection("right")}
          />
          <SelectionActionButton
            label={t("editor.mirror")}
            title={t("editor.mirrorTitle")}
            onClick={mirrorSelection}
          />
          <SelectionActionButton
            label={t("editor.reverse")}
            title={t("editor.reverseTitle")}
            onClick={reverseSelection}
          />
          <SelectionActionButton
            label={t("editor.shuffle")}
            title={t("editor.shuffleTitle")}
            onClick={shuffleSelection}
          />
          <SelectionActionButton
            label={props.mobile ? t("editor.halveTitle").replace(/\s*[(（][^()（）]*[)）]\s*$/, "") : "½"}
            title={t("editor.halveTitle")}
            onClick={() => scaleSelection(0.5)}
          />
          <SelectionActionButton
            label={props.mobile ? t("editor.doubleTitle").replace(/\s*[(（][^()（）]*[)）]\s*$/, "") : "2×"}
            title={t("editor.doubleTitle")}
            onClick={() => scaleSelection(2)}
          />
          <SelectionActionButton
            label={t("common.delete")}
            title={t("editor.deleteTitle")}
            danger
            onClick={deleteSelection}
          />
        </div>
      )}

      {!props.playtestMode && !props.hideClipboard && selectedNotes.length > 0 && (
        <NoteInspector
          selected={selectedNotes}
          notes={props.notes}
          readOnly={!!props.readOnly}
          onRetime={retimeNote}
        />
      )}
      {props.mobile && selectionCount > 0 && <div className="grid grid-cols-2 gap-2"><Button onClick={cutSelection} disabled={props.readOnly} data-sound="none">{t("mobile.cut")}</Button><Button onClick={() => setSelection(new Set())}>{t("mobile.clearSelection")}</Button></div>}
      </EditorPanel>

      <EditorPanel mobile={props.mobile} open={mobilePanel === "clipboard"} title={t("mobile.clipboard")} onClose={closeMobilePanel}>
      {showClipboard && <div
        ref={clipboardAreaRef}
        className={props.mobile ? "contents" : "pointer-events-none absolute right-0 top-0 z-20 pr-3 pt-[calc(3.5rem+var(--hud-top-right,0px))] transition-[padding-top] duration-300 ease-[var(--ease-emphasized)]"}
      >
        <div className="float-chip pointer-events-auto w-48 select-none p-2 text-xs text-slate-300">
          <div className="mb-1.5 flex items-center justify-between">
            <span className="font-medium text-slate-200">{t("editor.clipboard")}</span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  clearClipboard();
                  setClipboardStatus("");
                }}
                className="rounded px-1 py-0.5 text-2xs text-slate-500 transition hover:bg-white/[0.07] hover:text-slate-200"
                title={t("editor.clearClipboardTitle")}
              >
                {t("editor.clear")}
              </button>
              <kbd className="keycap !h-4 !text-[9px] !text-slate-500">Ctrl+V</kbd>
            </div>
          </div>
          {clipboard?.kind === "difficulty" ? (
            <div className="flex flex-col gap-1.5">
              <div className="flex items-start gap-2 rounded-md bg-yellow-400/[0.06] p-1.5 ring-1 ring-inset ring-yellow-300/30">
                <DifficultyClipLabel clip={clipboard} detailed />
              </div>
              <button
                type="button"
                onClick={paste}
                data-sound="none"
                disabled={props.readOnly || !props.onPasteDifficulty}
className="h-6 rounded-md bg-white/[0.06] px-2 text-2xs font-medium text-slate-200 transition hover:bg-white/[0.1] disabled:opacity-40"
                title={t("editor.addDifficultyTitle")}
              >
                {t("editor.addToMap")}
              </button>
            </div>
          ) : clipboard ? (
            <div className="flex flex-col gap-1.5">
              <div
                draggable={!props.readOnly}
                onDragStart={(e) => onClipDragStart(e, clipboard)}
                onDragEnd={clearClipDrag}
                title={t("editor.dragClipTitle")}
                className={`flex items-center gap-2 rounded-md bg-yellow-400/[0.06] p-1.5 ring-1 ring-inset ring-yellow-300/30 ${props.readOnly ? "" : "cursor-grab active:cursor-grabbing"}`}
              >
                <ClipThumb clip={clipboard} keyCount={props.keyCount} />
                <span className="min-w-0 text-2xs text-slate-400">
                  {t("editor.noteCount", { count: clipboard.notes.length })}
                </span>
                <SnapBadge pattern={clipboard.notes} />
              </div>
              {!props.readOnly && !props.mobile && (
                <span className="text-center text-2xs text-slate-500">{t("editor.dragOntoPlayfield")}</span>
              )}
              <button
                type="button"
                onClick={paste}
                data-sound="none"
                disabled={props.readOnly}
className="h-6 rounded-md bg-white/[0.06] px-2 text-2xs font-medium text-slate-200 transition hover:bg-white/[0.1] disabled:opacity-40"
                title={t("editor.pasteAtPlayheadTitle")}
              >
                {t("editor.pasteAtPlayhead")}
              </button>
              {props.onPublishPattern && (
                <button
                  type="button"
                  onClick={() =>
                    props.onPublishPattern?.(
                      clipboard.notes,
                      props.keyCount,
                    )
                  }
className="h-6 rounded-md bg-white/[0.06] px-2 text-2xs font-medium text-slate-200 transition hover:bg-white/[0.1] disabled:opacity-40"
                  title={t("editor.saveAsPresetTitle")}
                >
                  {t("editor.saveAsPreset")}
                </button>
              )}
            </div>
          ) : (
            <p className="text-xs text-slate-500">{t("editor.nothingCopied")}</p>
          )}

          {history.length > 1 && (
            <>
              <div className="mb-1 mt-2.5 text-2xs font-medium text-slate-500">
                {t("editor.pasteboard")}
              </div>
              <div className="flex flex-col gap-1">
                {history.map((item) => (
                  <button
                    key={item.id}
                    draggable={!props.readOnly && item.kind === "notes"}
                    onDragStart={(e) => {
                      if (item.kind === "notes") onClipDragStart(e, item);
                      else e.preventDefault();
                    }}
                    onDragEnd={clearClipDrag}
                    title={
                      item.kind === "notes"
                        ? t("editor.selectPatternTitle")
                        : t("editor.selectDifficultyTitle")
                    }
                    onClick={() => {
                      selectClip(item.id);
                      setClipboardStatus(
                        item.kind === "notes"
                          ? t("editor.notesReady", { count: item.notes.length })
                          : t("editor.difficultyReady", { name: item.difficulty.name || t("editor.difficulty") }),
                      );
                    }}
                    className={`flex min-h-[30px] items-center gap-2 rounded-md px-1.5 py-1 text-left ring-1 ring-inset transition ${
                      item.id === clipboard?.id
                        ? "bg-yellow-400/[0.08] ring-yellow-300/40"
                        : "bg-white/[0.03] ring-white/[0.05] hover:bg-white/[0.06]"
                    }`}
                  >
                    {item.kind === "notes" ? (
                      <>
                        <ClipThumb clip={item} keyCount={props.keyCount} small />
                        <span className="min-w-0 flex-1 text-2xs text-slate-400">
                          {t("editor.noteCount", { count: item.notes.length })}
                        </span>
                        <SnapBadge pattern={item.notes} />
                      </>
                    ) : (
                      <DifficultyClipLabel clip={item} />
                    )}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      </div>}
      </EditorPanel>

      <EditorPanel mobile={props.mobile} open={mobilePanel === "hitsounds"} title={t("hitsoundBar.title")} onClose={closeMobilePanel}>
      {hitsoundBarMounted && !props.zenMode && (
        <div
          className={`float-chip absolute bottom-3 left-1/2 flex w-max max-w-[calc(100%-1.5rem)] -translate-x-1/2 items-center gap-2 whitespace-nowrap px-2 py-1 text-xs text-slate-200 ${
            hitsoundBarClosing ? "hitsound-bar-out" : "hitsound-bar-in"
          }`}
        >
          <span className="pl-1 font-medium text-slate-300">{t("hitsoundBar.title")}</span>
          <div className="flex gap-0.5 rounded-md bg-black/25 p-0.5">
            {SAMPLE_SET_NAMES.map((name, s) => (
              <button
                key={name}
                onClick={() => setSampleSet(s)}
                className={`h-5 rounded px-2 capitalize transition ${
                  toolbarSampleSet === s
                    ? "bg-ink-500 text-slate-50 shadow-[0_1px_2px_rgb(0_0_0/0.4)]"
                    : "text-slate-400 hover:text-slate-100"
                }`}
                title={
                  s === 0
                    ? t("hitsoundBar.autoTitle")
                    : t("hitsoundBar.sampleSetTitle", { name })
                }
              >
                {s === 0 ? t("hitsoundBar.auto") : name}
              </button>
            ))}
          </div>
          <span className="h-4 w-px bg-white/[0.08]" />
          <div className="flex gap-1">
            <HitsoundAddBtn
              label={props.mobile ? t("hitsoundBar.whistle").replace(/\s*[(（][^()（）]*[)）]\s*$/, "") : "W"}
              title={t("hitsoundBar.whistle")}
              active={toolbarHasAddition(HITSOUND_WHISTLE)}
              onClick={() => toggleAddition(HITSOUND_WHISTLE)}
            />
            <HitsoundAddBtn
              label={props.mobile ? t("hitsoundBar.finish").replace(/\s*[(（][^()（）]*[)）]\s*$/, "") : "F"}
              title={t("hitsoundBar.finish")}
              active={toolbarHasAddition(HITSOUND_FINISH)}
              onClick={() => toggleAddition(HITSOUND_FINISH)}
            />
            <HitsoundAddBtn
              label={props.mobile ? t("hitsoundBar.clap").replace(/\s*[(（][^()（）]*[)）]\s*$/, "") : "C"}
              title={t("hitsoundBar.clap")}
              active={toolbarHasAddition(HITSOUND_CLAP)}
              onClick={() => toggleAddition(HITSOUND_CLAP)}
            />
          </div>
          <span className="text-2xs text-slate-500">
            {selectionCount > 0
              ? t("hitsoundBar.selected", { count: selectionCount })
              : t("hitsoundBar.newNotes")}
          </span>
          {props.onCopyHitsounds && (props.hitsoundSources?.length ?? 0) > 0 && (
            <>
              <span className="h-4 w-px bg-white/[0.08]" />
              <Menu
                label={t("hitsoundBar.copy")}
                className="!h-6 !px-2 !text-xs"
                items={[
                  ...(props.onCopyHitsoundsToAll
                    ? [
                        {
                          label: t("hitsoundBar.copyToAll"),
                          onClick: props.onCopyHitsoundsToAll,
                          title: t("hitsoundBar.copyToAllTitle"),
                        },
                        { separator: true as const },
                      ]
                    : []),
                  ...(props.hitsoundSources ?? []).map((s) => ({
                  label: t("hitsoundBar.copyFrom", { name: s.name, count: s.hitsoundCount }),
                  disabled: s.hitsoundCount === 0,
                  onClick: () => props.onCopyHitsounds?.(s.id),
                  title:
                    s.hitsoundCount === 0
                      ? t("hitsoundBar.noHitsounds")
                      : t("hitsoundBar.copyFromTitle", { name: s.name }),
                  })),
                ]}
              />
            </>
          )}
          <span className="h-4 w-px bg-white/[0.08]" />
          {!props.mobile && <span className="pr-1 text-2xs text-slate-500">{t("hitsoundBar.exit")}</span>}
        </div>
      )}
      </EditorPanel>
      {props.mobile && <Modal open={mobilePanel === "view"} title={t("mobile.view")} onClose={closeMobilePanel}>
        <div className="flex flex-col gap-5">
          <Field label={t("mobile.receptors")}><Toggle checked={receptorsOn} onChange={setReceptorsOn} aria-label={t("mobile.receptors")} /></Field>
          <Button onClick={() => { props.onToggleWaveformOverlay?.(); }}>{t("settings.waveformOnLane")}</Button>
          <Button onClick={() => { setSelection(new Set(propsRef.current.notes.map(n => n.id))); setMobilePanel("selection"); }}>{t("mobile.selectAll")}</Button>
          <p className="text-sm leading-relaxed text-slate-300">{t("mobile.helpBody")}</p>
        </div>
      </Modal>}
    </div>
  );
}
