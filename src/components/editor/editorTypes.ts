import { type ManiaKeymodeSkin, type ManiaNote, type TimingPoint, type ViewState } from "../../types";
import { type EditorKeybinds } from "../../lib/editorKeybinds";
import { type PatternNote } from "../../lib/patterns";
import type { prepareNotePaste } from "../../lib/editorClipboard";
import { type DifficultyClip, type NoteClip } from "../../lib/clipboardStore";
import { type LaneColourScheme } from "../../lib/laneColours";
import type { Waveform } from "../../hooks/useWaveform";
import type { ReactNode, Ref } from "react";
import type { CornerWidgetId } from "../../lib/editorDock";
import { type AudioSeekSignal, type AudioSeekTransition } from "../../lib/audioSeek";
import type { EditorViewportChannel } from "../../lib/editorViewport";
import type { EditorComment } from "../../lib/commentLayout";
import type { EditorTool } from "../../lib/placementTool";
import type { PlaytestScoreStore } from "../../lib/playtestScoreStore";
import type { OsuTimestamp } from "../../lib/osuTimestamp";

/**
 * Types the editor's component and its hooks share.
 */

export type HitsoundSource = {
  id: string;
  name: string;
  hitsoundCount: number;
  noteCount: number;
};

export type ManiaEditorProps = {
  comments?: EditorComment[];
  commentOwnerId?: string | null;
  onOpenComment?: (comment: EditorComment) => void;
  onOpenDifficultyComments?: () => void;
  /** Delivered after the referenced difficulty mounts, then acknowledged once. */
  timestampRequest?: OsuTimestamp | null;
  onTimestampHandled?: () => void;
  mobile?: boolean;
  touchMode?: "move" | "note" | "select" | "erase";
  controlsRef?: Ref<MobileEditorControls>;
  onPlaytestTouchPress?: (pointerId: number, column: number, stamp: number) => void;
  onPlaytestTouchRelease?: (pointerId: number, stamp: number) => void;
  patternTitle?: string;
  difficultyName?: string;
  notes: ManiaNote[];
  keyCount: number;
  timingPoints: TimingPoint[];
  previewTime: number;
  view: ViewState;
  getCurrentTime: () => number;
  getVisualCurrentTime: (frameNow?: number) => number;
  isVisualSeekActive: (frameNow?: number) => boolean;
  isPlaying: boolean;
  seekSignal?: AudioSeekSignal;
  backgroundUrl: string | null;
  /** Identifies the picture itself, so the same image on another difficulty
   * carries over instead of fading in again. Defaults to the URL. */
  backgroundKey?: string | null;
  videoUrl?: string | null;
  videoOffsetMs?: number;
  playbackRate?: number;
  /**
   * Rate this difficulty's times are written against. Editor times are map
   * times, so anything measured against the raw audio file (waveform buckets,
   * video position) has to be converted through this.
   */
  timeScale?: number;
  dimBackground: number;
  /** Blur on the background picture, in pixels; 0 leaves it sharp. */
  backgroundBlur?: number;
  /** Lane waveform transparency, 0–100%; 75 keeps the original look. */
  waveformTransparency?: number;
  skin: ManiaKeymodeSkin | null;
  playfieldScale: number;
  noteHeightScale: number;
  longNoteBodyScale: number;
  smoothScrolling?: boolean;
  upscroll?: boolean;
  zenMode: boolean;
  onPlaceNote: (note: ManiaNote) => void;
  onDeleteNote: (id: string) => void;
  onAddNotes: (notes: ManiaNote[]) => void;
  onDeleteNotes: (ids: string[]) => void;
  onMoveNotes: (notes: ManiaNote[]) => void;
  onView: (view: ViewState) => void;
  onSeek: (ms: number, transition?: AudioSeekTransition) => void;
  currentHitSound: number;
  currentSampleSet: number;
  onCurrentHitSound: (value: number) => void;
  onCurrentSampleSet: (value: number) => void;
  hitsoundSources?: HitsoundSource[];
  onCopyHitsounds?: (sourceId: string) => void;
  /** Default-skin note colours: the usual set or the colourblind one. */
  laneColourScheme?: LaneColourScheme;
  /** Notes take the colour of their beat divisor instead of their lane's. */
  snapColours?: boolean;
  /** A lane to light up briefly; `at` is a performance.now() timestamp. */
  laneFlash?: { column: number; at: number } | null;
  /** Copies this difficulty's hitsounds onto every difficulty on the same audio. */
  onCopyHitsoundsToAll?: () => void;
  onPublishPattern?: (pattern: PatternNote[], keyCount: number) => void;
  /** Adds a difficulty pasted from the clipboard, with its files, to the open map. */
  onPasteDifficulty?: (clip: DifficultyClip) => void;
  /** For the reference playfield, which has nothing to paste into. */
  hideClipboard?: boolean;
  readOnly?: boolean;
  keyboardShortcuts?: boolean;
  playtestMode?: boolean;
  heldLnIdsRef?: { readonly current: { has(id: string): boolean } };
  consumedIdsRef?: { readonly current: { has(id: string): boolean } };
  pressedColumnsRef?: { readonly current: { has(column: number): boolean } };
  /**
   * Playtest only: pixels the judgement line sits further from the screen
   * edge. Receptors, notes and judging all use that line.
   */
  hitPosition?: number;
  /** Draw the glow under a column as a note is hit. */
  hitLight?: boolean;
  /**
   * Playtest in osu! skin layout: with a skin, the stage is placed and sized
   * the way osu!stable places it (ColumnStart, ColumnWidth, HitPosition) and
   * the skin's combo, hit bursts, score and health bar are drawn here.
   * Cascade's playfield zoom and judgement line offset do not apply.
   */
  osuLayout?: boolean;
  /** The run's score and health, for the skin's HUD and hit lighting. */
  playtestScore?: PlaytestScoreStore;
  /** Which of the skin's HUD pieces show in osu! layout. All show when unset. */
  osuHud?: { combo: boolean; judgement: boolean; score: boolean; health: boolean };
  /** Playfield size in osu! layout, relative to the skin's own. */
  osuScale?: number;
  /** HUD-editor placements of the skin's combo, hit burst and score in osu! layout. */
  skinHudPlacements?: Partial<Record<"combo" | "judgement" | "accuracy", { x: number; y: number; scale: number }>>;
  /**
   * Filled every frame with where the skin's combo, hit burst and score sit
   * before placement, in CSS px of the canvas, for the HUD editor's handles.
   */
  skinHudBoxesRef?: {
    current: Partial<Record<"combo" | "judgement" | "accuracy", { x: number; y: number; width: number; height: number }>> | null;
  };
  /** The HUD editor is open: the skin shows a sample combo and hit burst while none is live. */
  hudPreview?: boolean;
  /** Draw the skin's art beside the stage. On when unset. */
  skinStageArt?: boolean;
  /** Draw the skin's stage bottom (its lane cover). On when unset. */
  skinLaneCover?: boolean;
  /** Bar lines for osu! layout: the start of each measure, in map time. */
  barlines?: readonly number[];
  /**
   * Filled with where the playfield and its judgement line are, in CSS pixels
   * of the canvas, every frame; the HUD editor lays its handles over them.
   */
  playfieldBoundsRef?: {
    current: { left: number; width: number; hitY: number; height: number } | null;
  };
  /** Receives the time range on screen each frame, for the map overview. */
  viewportChannel?: EditorViewportChannel;
  /** Long notes let go or missed, drawn dimmed as they scroll by. */
  droppedIdsRef?: { readonly current: { has(id: string): boolean } };
  waveformOverlay?: Waveform | null;
  onToggleWaveformOverlay?: () => void;
  missWindowMs?: number;
  hideHints?: boolean;
  /**
   * Places the receptors hint and the tool switch in the playfield's corners
   * (Arrange panels). `available` is false where the editor would not show
   * it (zen mode, playtest, a phone). Without it they sit top left.
   */
  renderCorner?: (id: Extract<CornerWidgetId, "receptors" | "tools">, node: ReactNode, available: boolean) => ReactNode;
  bookmarks?: number[];
  /** Length of the loaded audio in map time; bounds the playable range. */
  songEndMs?: number;
  trimStartMs?: number;
  trimEndMs?: number;
  showTimingLines?: boolean;
  /** Warp scroll by green-point SV (playtest, or editor playback preview). */
  svPreview?: boolean;
  /** Also scale scroll with BPM, the way osu!mania stable does. */
  svBpmScroll?: boolean;
  /** Reports the current note selection: its time span (for the SV modal) and ids. */
  onSelectionRange?: (
    range: {
      start: number;
      end: number;
      count: number;
      ids: ReadonlySet<string>;
    } | null,
  ) => void;
  /** Remappable notefield shortcuts; falls back to the defaults. */
  editorKeybinds?: EditorKeybinds;
};

export type MobileEditorControls = {
  openPanel: (panel: "selection" | "clipboard" | "hitsounds" | "view") => void;
  selectAll: () => void;
  clearSelection: () => void;
  copy: () => void;
  cut: () => void;
  paste: () => void;
  delete: () => void;
  /** Jumps to an osu! timestamp and selects the notes it names, as pasting one does. */
  goToTimestamp: (stamp: OsuTimestamp) => void;
};

export type DragState = {
  column: number;
  startTime: number;
  currentTime: number;
  replace?: ManiaNote;
  /** Dragging an existing long note's tail; currentTime is its new end. */
  resize?: boolean;
  /**
   * Pressed on the edge of a tail's handle, over empty lane, with Note or Hold: a
   * click without dragging places a note at this time instead.
   */
  placeOnClick?: number;
  /**
   * The Note tool: a regular note goes where the pointer is let go, and the
   * drag never turns it into a long note.
   */
  noteOnly?: boolean;
};

export type InteractionMode = EditorTool;

export type SelectionDragState = {
  startX: number;
  startY: number;
  startTime: number;
  currentX: number;
  currentY: number;
  currentTime: number;
  rawY: number;
};

export type MoveDragState = {
  startX: number;
  startY: number;
  colDelta: number;
  timeDelta: number;
  moved: boolean;
  timeMoved: boolean;
  origin: ({
    id: string;
    column: number;
    startTime: number;
    endTime?: number;
  } & Partial<ManiaNote>)[];
};

/** A sideways drag onto other notes, waiting for the mapper to swap them. */
export type PendingLaneSwap = {
  /** The chart the swap was worked out on; any edit since cancels it. */
  base: ManiaNote[];
  moved: ManiaNote[];
  displaced: ManiaNote[];
  /** Every note the swap moves, where it would go. */
  preview: Map<string, ManiaNote>;
  displacedIds: Set<string>;
  /** Where the drag was dropped, for the popover. */
  x: number;
  y: number;
};

export type Clip = NoteClip;

export type ClipDropPreview = {
  clip: Clip;
  column: number;
  base: number;
  notes: ManiaNote[];
  timingPoints: TimingPoint[];
  keyCount: number;
  snapDivisor: number;
  lo: number;
  hi: number;
  result: ReturnType<typeof prepareNotePaste>;
  acceptedIds: Set<string>;
};
