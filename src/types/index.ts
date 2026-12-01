import type { SnapPresetId } from "../lib/snapPresets";
import {
  DEFAULT_CORNER_LAYOUT,
  DEFAULT_DOCK_LAYOUT,
  type CornerLayout,
  type DockLayout,
} from "../lib/editorDock";
import { DEFAULT_THEME, type ThemeSettings } from "../lib/theme";
import {
  DEFAULT_HOLD_CONFIRM_MS,
  DEFAULT_PARALLAX_STRENGTH,
} from "../lib/interfaceFeel";
import type { SkinFiles } from "../lib/skin/assets";
import type { SkinIni } from "../lib/skin/ini";
import type { ManiaSkinAssets } from "../lib/skin/maniaAssets";
import type { SkinTextureStore } from "../lib/skin/textures";

export type ManiaNote = {
  id: string;
  column: number;
  startTime: number;
  endTime?: number;
  hitSound?: number;
  sampleSet?: number;
  additionSet?: number;
  sampleIndex?: number;
  sampleVolume?: number;
  sampleFile?: string;
};

export const HITSOUND_WHISTLE = 2;
export const HITSOUND_FINISH = 4;
export const HITSOUND_CLAP = 8;

export const SAMPLE_SET_NAMES = ["auto", "normal", "soft", "drum"] as const;

/** Free placement: notes land on the exact millisecond, with no grid. */
export const FREE_SNAP = 0;

export type SnapDivisor = number;

/**
 * Real beat divisors offered by the editor. Free snap stays out of this list.
 */
export const SNAP_DIVISORS: SnapDivisor[] = Array.from(
  { length: 48 },
  (_, index) => index + 1,
);

/** What the snap picker offers, in order: every divisor, then free. */
export const SNAP_OPTIONS: SnapDivisor[] = [...SNAP_DIVISORS, FREE_SNAP];

export type TimingPoint = {
  id: string;
  time: number;
  uninherited: boolean;
  bpm: number;
  sv: number;
  meter: number;
  sampleSet: number;
  sampleIndex: number;
  volume: number;
  kiai: boolean;
  omitFirstBarline: boolean;
};

export const MIN_SV = 0.01;
export const MAX_SV = 10;

export function svToBeatLength(sv: number): number {
  return -100 / clampSv(sv);
}

export function beatLengthToSv(beatLength: number): number {
  if (!(beatLength < 0)) return 1;
  return clampSv(-100 / beatLength);
}

export function clampSv(sv: number): number {
  if (!Number.isFinite(sv)) return 1;
  return Math.max(MIN_SV, Math.min(MAX_SV, sv));
}

const TIMING_DEFAULTS = {
  bpm: 120,
  sv: 1,
  meter: 4,
  sampleSet: 1,
  sampleIndex: 0,
  volume: 100,
  kiai: false,
  omitFirstBarline: false,
};

export function makeRedPoint(
  time: number,
  bpm = 120,
  extra: Partial<TimingPoint> = {},
): TimingPoint {
  return {
    ...TIMING_DEFAULTS,
    id: uid("tp"),
    time: Number.isFinite(time) ? time : 0,
    uninherited: true,
    bpm,
    ...extra,
  };
}

export function makeGreenPoint(
  time: number,
  sv = 1,
  extra: Partial<TimingPoint> = {},
): TimingPoint {
  return {
    ...TIMING_DEFAULTS,
    id: uid("tp"),
    time: Number.isFinite(time) ? time : 0,
    uninherited: false,
    sv: clampSv(sv),
    ...extra,
  };
}

export function normalizeTimingPoint(p: Partial<TimingPoint>): TimingPoint {
  return {
    ...TIMING_DEFAULTS,
    id: p.id ?? uid("tp"),
    time: typeof p.time === "number" && Number.isFinite(p.time) ? p.time : 0,
    uninherited: p.uninherited ?? true,
    bpm: p.bpm ?? TIMING_DEFAULTS.bpm,
    sv: clampSv(p.sv ?? TIMING_DEFAULTS.sv),
    meter: p.meter ?? TIMING_DEFAULTS.meter,
    sampleSet: p.sampleSet ?? TIMING_DEFAULTS.sampleSet,
    sampleIndex: p.sampleIndex ?? TIMING_DEFAULTS.sampleIndex,
    volume: p.volume ?? TIMING_DEFAULTS.volume,
    kiai: p.kiai ?? TIMING_DEFAULTS.kiai,
    omitFirstBarline: p.omitFirstBarline ?? TIMING_DEFAULTS.omitFirstBarline,
  };
}

export function normalizeTimingPoints(points: Partial<TimingPoint>[]): TimingPoint[] {
  return points.map(normalizeTimingPoint);
}

export type SongMeta = {
  title: string;
  artist: string;
  creator: string;
  tags?: string;
  source?: string;
  /**
   * Original-script metadata. Kept separate from the romanised title/artist so
   * a round-trip through Cascade doesn't overwrite it — osu! stores both.
   */
  titleUnicode?: string;
  artistUnicode?: string;
  /**
   * Identifies the uploaded beatmapset. Preserved so an exported map still
   * updates the existing submission instead of looking like a brand-new one.
   */
  beatmapSetId?: number;
};

export type SmMeta = {
  subtitle?: string;
  titleTranslit?: string;
  subtitleTranslit?: string;
  artistTranslit?: string;
  genre?: string;
  displayBpm?: string;
  selectable?: "YES" | "NO";
  sampleLength?: number;
  listnotes?: string;
};

/**
 * What Discord shows: nothing, just Cascade, what you are doing without naming
 * the map ("activity"), or the song and difficulty too.
 */
export type DiscordPresenceMode = "off" | "minimal" | "activity" | "detailed";

export type Difficulty = {
  id: string;
  sourceFormat?: "osu" | "sm" | "qua" | "mc";
  smMeta?: SmMeta;
  name: string;
  audioFilename?: string;
  /**
   * Playback rate this difficulty's timing is written against, relative to the
   * source audio file. All times on this difficulty live in "map time"
   * (audioMs / audioRate); the editor plays the shared audio file this much
   * faster so notes stay in sync. Undefined or 1 means unchanged.
   */
  audioRate?: number;
  /**
   * Time-stretch the audio instead of resampling it, so the rate change keeps
   * the original pitch. Undefined/false matches osu!'s DT/HT, where pitch
   * shifts with speed.
   */
  preservePitch?: boolean;
  backgroundFilename?: string;
  videoFilename?: string;
  videoOffsetMs?: number;
  keyCount: number;
  hpDrainRate: number;
  overallDifficulty: number;
  /** Identifies this difficulty within an uploaded set; 0 when unsubmitted. */
  beatmapId?: number;
  /** [General] SampleSet — the difficulty's default hitsound bank. */
  sampleSet?: string;
  previewTime: number;
  bookmarks?: number[];
  /** Cascade-only labels keyed by the rounded bookmark timestamp. */
  bookmarkLabels?: Record<string, string>;
  trimStartMs?: number;
  trimEndMs?: number;
  fadeInMs?: number;
  fadeOutMs?: number;
  timingPoints: TimingPoint[];
  notes: ManiaNote[];
};

export type LoadedFile = {
  name: string;
  url: string;
  blob: Blob;
};

export const MIN_SCROLL_SPEED = 3;
export const MAX_SCROLL_SPEED = 45;

export type ViewState = {
  scrollSpeed: number;
  snapDivisor: SnapDivisor;
};

let idCounter = 0;
export function uid(prefix = "id"): string {
  idCounter += 1;
  return `${prefix}_${Date.now().toString(36)}_${idCounter.toString(36)}`;
}

export const DEFAULT_SONG_META: SongMeta = {
  title: "Untitled",
  artist: "Unknown Artist",
  creator: "Mapper",
};

export function makeDifficulty(name = "Normal", keyCount = 4): Difficulty {
  return {
    id: uid("diff"),
    name,
    keyCount,
    hpDrainRate: 7,
    overallDifficulty: 7,
    previewTime: -1,
    timingPoints: defaultTimingPoints(),
    notes: [],
  };
}

export function defaultTimingPoints(): TimingPoint[] {
  return [makeRedPoint(0, 120)];
}

export const DEFAULT_VIEW: ViewState = {
  scrollSpeed: 25,
  snapDivisor: 4,
};

export type BackgroundScope = "mapset" | "difficulty";

export type HitsoundSet = "normal" | "soft" | "drum";

export const HITSOUND_SETS: HitsoundSet[] = ["normal", "soft", "drum"];

export type HitsoundSkinSource = "visual" | "default" | "selected";

export type HumanizeSettings = {
  enabled: boolean;
  biasMs: number;
  jitterMs: number;
  missChance: number;
  slipChance: number;
  releaseJitterMs: number;
  seed: number;
};

export const DEFAULT_HUMANIZE: HumanizeSettings = {
  enabled: false,
  biasMs: 0,
  jitterMs: 11,
  missChance: 0.005,
  slipChance: 0.1,
  releaseJitterMs: 22,
  seed: 0,
};

export type SkillCapability = {
  jackNps: number;
  handNps: number;
  chordSize: number;
  lnSkill: number;
  staminaSec: number;
  recoverySec: number;
};

export type DanSelection = {
  regularLevel: number;
  lnLevel: number;
};

export type DanSelections = Partial<Record<"4" | "7", DanSelection>>;

export type SkillSettings = SkillCapability & {
  enabled: boolean;
  lnProfile?: SkillCapability;
  danSelections?: DanSelections;
};

export type SkillPresetName =
  | "beginner"
  | "intermediate"
  | "advanced"
  | "expert"
  | "superhuman";

export const SKILL_PRESETS: Record<SkillPresetName, SkillCapability> = {
  beginner: {
    jackNps: 2.5,
    handNps: 4,
    chordSize: 2,
    lnSkill: 0.2,
    staminaSec: 12,
    recoverySec: 6,
  },
  intermediate: {
    jackNps: 4,
    handNps: 6.5,
    chordSize: 3,
    lnSkill: 0.35,
    staminaSec: 20,
    recoverySec: 5,
  },
  advanced: {
    jackNps: 5.5,
    handNps: 9,
    chordSize: 4,
    lnSkill: 0.5,
    staminaSec: 30,
    recoverySec: 4,
  },
  expert: {
    jackNps: 7.5,
    handNps: 13,
    chordSize: 5,
    lnSkill: 0.68,
    staminaSec: 45,
    recoverySec: 3,
  },
  superhuman: {
    jackNps: 11,
    handNps: 18,
    chordSize: 6,
    lnSkill: 0.88,
    staminaSec: 90,
    recoverySec: 2,
  },
};

export const DEFAULT_SKILL: SkillSettings = {
  enabled: true,
  jackNps: 7.02,
  handNps: 12.03,
  chordSize: 4,
  lnSkill: 0.64,
  staminaSec: 41.36,
  recoverySec: 3.24,
  lnProfile: {
    jackNps: 4.55,
    handNps: 7.42,
    chordSize: 3,
    lnSkill: 0.41,
    staminaSec: 23.67,
    recoverySec: 4.63,
  },
  danSelections: {
    "4": { regularLevel: 13, lnLevel: 0 },
    "7": { regularLevel: 5, lnLevel: 5 },
  },
};

/** A skin playtest draws with instead of the editor's; "none" is the built-in look. */
export type PlaytestSkinChoice =
  | { source: "none" }
  | { source: "preset" | "saved"; fileName: string };

/** The parts of the playtest HUD that can be moved and resized. */
export const HUD_ELEMENTS = [
  "combo",
  "judgement",
  "accuracy",
  "counts",
  "errorBar",
  "keys",
  "npsGraph",
  "runStats",
] as const;
export type HudElementId = (typeof HUD_ELEMENTS)[number];

/** Where a HUD element sits: pixels from its default spot, and its size. */
export type HudPlacement = { x: number; y: number; scale: number };

export type PlaytestSettings = {
  /** null keeps whatever skin the editor is using. */
  skin: PlaytestSkinChoice | null;
  scrollSpeed: number;
  zoom: number;
  rate: number;
  backgroundDim: number;
  /**
   * Real ms the whole gameplay clock is moved against the music, notes and
   * judging together. Negative when the music is heard late.
   */
  audioOffsetMs: number;
  /** Real ms added to presses and releases only, for a lagging input path. */
  inputOffsetMs: number;
  /** Pixels the judgement line sits further from the screen edge than usual. */
  hitPosition: number;
  showJudgements: boolean;
  showCombo: boolean;
  showAccuracy: boolean;
  showHitError: boolean;
  showErrorBar: boolean;
  useSkinComboFont: boolean;
  useSkinJudgements: boolean;
  /**
   * osu! skin layout: with a skin in use, a run is laid out and drawn the way
   * osu!stable draws that skin (stage position and size from skin.ini, the
   * skin's combo, hit bursts, score and health bar, and its ranking screen at
   * the end), instead of Cascade's centred playfield and own HUD.
   */
  osuLayout: boolean;
  /**
   * Playfield size in osu! skin layout, relative to the skin's own (1 = as
   * osu! draws it). Columns, notes and keys scale together; the screen's own
   * pieces (the stage bottom, the HUD) do not.
   */
  skinScale: number;
  /** Moved or resized skin HUD pieces in osu! skin layout (combo, hit burst, score). */
  skinHud: Partial<Record<HudElementId, HudPlacement>>;
  keybinds: Record<number, string[]>;
  quickRestartKey: string;
  showNpsGraph: boolean;
  showRunStats: boolean;
  showCounts: boolean;
  showKeys: boolean;
  /** Moved or resized HUD elements; the rest keep their default place. */
  hud: Partial<Record<HudElementId, HudPlacement>>;
  /**
   * Which HUD elements show on a phone, kept apart from the desktop's own
   * choices. Ones never set follow PHONE_HUD_DEFAULTS, which leave most off.
   */
  phoneHud: Partial<Record<HudElementId, boolean>>;
  humanize: HumanizeSettings;
  skill: SkillSettings;
};

export const ALT_WHEEL_ACTIONS = [
  "interfaceScale",
  "timelineZoom",
  "playfieldScale",
  "volume",
] as const;

export type AltWheelAction = (typeof ALT_WHEEL_ACTIONS)[number];

export function isAltWheelAction(value: unknown): value is AltWheelAction {
  return ALT_WHEEL_ACTIONS.some((action) => action === value);
}

/** "song" follows the menu music's art; "custom" uses the account's upload. */
export type MenuBackgroundMode = "song" | "custom";

/**
 * Where the map overview panel sits in the editor area, in CSS pixels. `x` is
 * measured from the edge named by `side`, so a panel kept on the right stays
 * there when the window is resized.
 */
export type MapOverviewRect = {
  side: "left" | "right";
  x: number;
  y: number;
  width: number;
  height: number;
};

export type MapOverviewLayout = {
  /** "fit" squeezes the whole map into the panel; "scroll" keeps `zoom`. */
  mode: "fit" | "scroll";
  /** Scrollable mode's scale, in pixels per second of map time. */
  zoom: number;
  /** null until the panel is first moved or resized; it then has a default spot. */
  rect: MapOverviewRect | null;
};

export type AppSettings = {
  waveformSensitivity: number;
  uiScale: number;
  altWheelAction: AltWheelAction;
  playfieldScale: number;
  /**
   * Pixels the editor's judgement line sits further from the scroll edge than
   * usual. Playtest keeps its own under PlaytestSettings.hitPosition, so the
   * two modes can put the line in different places.
   */
  playfieldHitPosition: number;
  noteHeightScale: number;
  longNoteBodyScale: number;
  hitsoundsEnabled: boolean;
  hitsoundSet: HitsoundSet;
  hitsoundVolume: number;
  /** Scales every sound Cascade makes: music, hitsounds and interface sounds. */
  masterVolume: number;
  /** Share of the volume kept while another window or tab is in front, 0..1. */
  unfocusedVolume: number;
  /** The beat divisor preset the step keys move through. */
  snapPreset: SnapPresetId;
  /** The mapper's own divisor preset; empty leaves it out of the cycle. */
  customSnapDivisors: number[];
  /** Playback under 100% keeps the song's pitch instead of dropping it. */
  keepPitchWhenSlowed: boolean;
  dimBackground: number;
  /** Blur on the editor background, in pixels; 0 leaves the picture sharp. */
  backgroundBlur: number;
  smoothScrolling: boolean;
  showWaveform: boolean;
  /** How see-through the lane waveform is, 0 (strongest) to 100 (hidden). */
  waveformTransparency: number;
  showTimingLines: boolean;
  difficultyPanelOpen: boolean;
  showBottomTimeline: boolean;
  simplifyBottomTimeline: boolean;
  showPpCounter: boolean;
  showPatternTools: boolean;
  /** Stream, jack and other skillset difficulty drawn along the timeline. */
  showSkillsetGraph: boolean;
  /** The graph is folded to its header row until the user opens it. */
  skillsetGraphCollapsed: boolean;
  /** Which the graph shows: the MSD skillsets as bars or osu!'s star rating as a line. */
  skillsetGraphMode: "msd" | "stars";
  /** The graph has been swapped at least once, so its swap pill stops shining. */
  skillsetGraphSwapSeen: boolean;
  /** The active difficulty's stats (BPM, notes, LN share, NPS, columns). */
  showDifficultyInfo: boolean;
  /** Where the editor's panels sit around the playfield (Appearance). */
  editorLayout: DockLayout;
  /** Which playfield corner each small widget floats in, nearest the corner first (Arrange panels). */
  editorCorners: CornerLayout;
  /** The receptors hint ("Receptors on · press R") in its corner. */
  showReceptorsChip: boolean;
  /** The Note, Hold and Select switch in its corner. */
  showToolSwitcher: boolean;
  /** Accent and background colours (Appearance). */
  theme: ThemeSettings;
  /** The floating overview of the whole chart. Off until the mapper turns it on. */
  showMapOverview: boolean;
  mapOverview: MapOverviewLayout;
  /** Default-skin notes use a palette that stays distinct for colour blindness. */
  /** The glow under a column as a note is hit. Some skins draw their own. */
  hitLight: boolean;
  /** The skin's art beside the stage (StageLeft, StageRight). */
  skinStageArt: boolean;
  /** The skin's stage bottom, which skins often use as a lane cover. */
  skinLaneCover: boolean;
  colourblindLanes: boolean;
  /** Editor notes take the colour of the beat divisor they sit on. */
  snapColouredNotes: boolean;
  /** Changing a red line's time or BPM carries the notes under it along. */
  moveNotesWithTiming: boolean;
  upscroll: boolean;
  svPreviewPlayback: boolean;
  bpmAffectsScroll: boolean;
  localAutosaveEnabled: boolean;
  /** Send the anonymous usage events described in the privacy policy. */
  shareUsageStats: boolean;
  exportPngBackgroundsAsJpeg: boolean;
  exportJpegQuality: number;
  /** Exported maps carry "Cascade" in their tags. */
  addCascadeTag: boolean;
  offerMapCardAfterExport: boolean;
  discordPresence: DiscordPresenceMode;
  uiSoundsEnabled: boolean;
  uiSoundVolume: number;
  /**
   * Show a song's title and artist in the script they were written in, where
   * the map carries one, rather than the romanised fields.
   */
  preferOriginalMetadata: boolean;
  /** How long a destructive button must be held before it fires. */
  holdConfirmMs: number;
  /** How far backgrounds drift with the pointer; 1 is the old behaviour. */
  parallaxStrength: number;
  showMenuPlayers: boolean;
  hideStatus: boolean;
  menuMusicEnabled: boolean;
  /** Whether the main menu shows the playing song's art or your own picture. */
  menuBackgroundMode: MenuBackgroundMode;
  /** The menu logo's beat sounds come from the equipped skin, not lazer. */
  logoSkinHitsounds: boolean;
  /** The occasional "Did you know?" tips in the main menu. */
  menuTipsEnabled: boolean;
  introEnabled: boolean;
  shortcutNoticesEnabled: boolean;
  performanceMode: boolean;
  osuListenerEnabled: boolean;
  playtest: PlaytestSettings;
  /** Rebindable editor shortcuts (KeyboardEvent.code per action); defaults
   * are filled in by normalizeEditorKeybinds at load time. */
  editorKeybinds: Record<string, string>;
};

/**
 * One key count of a skin, ready to draw: its skin.ini settings with osu!'s
 * defaults filled in and every image resolved with osu!'s lookup rules (see
 * lib/skin/maniaAssets). Images decode on first use through `textures`.
 */
export type ManiaKeymodeSkin = {
  keys: number;
  /**
   * Whether skin.ini has a [Mania] block for this key count. osu! draws an
   * undeclared keymode from the skin's shared mania-note art all the same, so
   * the editor builds those too, but only a declared one is a layout the
   * author actually designed, which is what the skin picker lists.
   */
  declared: boolean;
  assets: ManiaSkinAssets;
  files: SkinFiles;
  textures: SkinTextureStore;
  skinName: string;
};

export type LoadedSkin = {
  name: string;
  author: string;
  fileName: string;
  blob: Blob;
  /** skin.ini `Version`, as a number (latest is 2.7). */
  version: number;
  ini: SkinIni;
  files: SkinFiles;
  textures: SkinTextureStore;
  keymodes: Record<number, ManiaKeymodeSkin>;
  hitsounds: Record<string, Blob>;
  /** Releases decoded images and object URLs. Safe to call twice. */
  dispose(): void;
};

export const DEFAULT_APP_SETTINGS: AppSettings = {
  waveformSensitivity: 1,
  uiScale: 1,
  altWheelAction: "interfaceScale",
  playfieldScale: 1.5,
  playfieldHitPosition: 0,
  noteHeightScale: 1.35,
  longNoteBodyScale: 0.75,
  hitsoundsEnabled: true,
  hitsoundSet: "normal",
  hitsoundVolume: 0.18,
  masterVolume: 1,
  unfocusedVolume: 0.3,
  snapPreset: "common",
  customSnapDivisors: [],
  keepPitchWhenSlowed: true,
  dimBackground: 82,
  backgroundBlur: 0,
  smoothScrolling: true,
  showWaveform: false,
  waveformTransparency: 75,
  showTimingLines: true,
  difficultyPanelOpen: true,
  showBottomTimeline: true,
  simplifyBottomTimeline: false,
  showPpCounter: true,
  showPatternTools: true,
  showSkillsetGraph: true,
  skillsetGraphCollapsed: true,
  skillsetGraphMode: "msd",
  skillsetGraphSwapSeen: false,
  showDifficultyInfo: true,
  editorLayout: DEFAULT_DOCK_LAYOUT,
  editorCorners: DEFAULT_CORNER_LAYOUT,
  showReceptorsChip: true,
  showToolSwitcher: true,
  theme: DEFAULT_THEME,
  showMapOverview: false,
  mapOverview: { mode: "fit", zoom: 48, rect: null },
  hitLight: true,
  skinStageArt: true,
  skinLaneCover: true,
  colourblindLanes: false,
  snapColouredNotes: false,
  moveNotesWithTiming: false,
  upscroll: false,
  svPreviewPlayback: false,
  bpmAffectsScroll: false,
  localAutosaveEnabled: true,
  shareUsageStats: true,
  discordPresence: "detailed",
  exportPngBackgroundsAsJpeg: true,
  exportJpegQuality: 0.9,
  addCascadeTag: true,
  offerMapCardAfterExport: true,
  uiSoundsEnabled: true,
  uiSoundVolume: 1,
  preferOriginalMetadata: false,
  holdConfirmMs: DEFAULT_HOLD_CONFIRM_MS,
  parallaxStrength: DEFAULT_PARALLAX_STRENGTH,
  showMenuPlayers: true,
  hideStatus: false,
  menuMusicEnabled: true,
  menuBackgroundMode: "song",
  logoSkinHitsounds: false,
  menuTipsEnabled: true,
  introEnabled: true,
  shortcutNoticesEnabled: true,
  performanceMode: false,
  osuListenerEnabled: true,
  playtest: {
    skin: null,
    scrollSpeed: 35,
    zoom: 1.5,
    rate: 1,
    backgroundDim: 82,
    audioOffsetMs: 0,
    inputOffsetMs: 0,
    hitPosition: 0,
    showJudgements: true,
    showCombo: true,
    showAccuracy: true,
    showHitError: true,
    showErrorBar: true,
    useSkinComboFont: true,
    useSkinJudgements: true,
    osuLayout: true,
    skinScale: 1,
    skinHud: {},
    keybinds: {},
    quickRestartKey: "Backquote",
    showNpsGraph: true,
    showRunStats: true,
    showCounts: true,
    showKeys: true,
    hud: {},
    phoneHud: {},
    humanize: DEFAULT_HUMANIZE,
    skill: DEFAULT_SKILL,
  },
  editorKeybinds: {},
};

export const MIN_KEYS = 1;
export const MAX_KEYS = 18;
