import { useNotificationInbox } from "./app/useNotificationInbox";
import { useSkins } from "./app/useSkins";
import { AppHeader } from "./app/AppHeader";
import { PhoneEditorDock, type PhoneTool } from "./components/mobile/PhoneEditorDock";
import { PhoneTimeline } from "./components/mobile/PhoneTimeline";
import { PhonePlaytestControls } from "./components/mobile/PhonePlaytestControls";
import type { MobileEditorControls } from "./components/editor/editorTypes";
import { AppToasts } from "./app/AppToasts";
import {
  clearConnectRequest,
  rememberProjectForLogin,
  takeConnectRequest,
  takeProjectAfterLogin,
} from "./lib/loginResume";
import { LoginDialog } from "./components/auth/LoginDialog";
import {
  AccountPromptModal,
  type AccountReason,
} from "./components/menus/AccountPromptModal";
import type { ImportProblem, SetImportError } from "./lib/importErrors";
import { describeImportFailure } from "./lib/importErrors";
import { buildPaletteCommands } from "./app/paletteCommands";
import { useEditorHotkeys } from "./app/useEditorHotkeys";
import { useCloudProject, type CloudOpenResult } from "./app/useCloudProject";
import { useLocalSave } from "./app/useLocalSave";
import { useFilesInUse } from "./app/useFilesInUse";
import { useRecoveryActions } from "./app/useRecoveryActions";
import { useProjectLoading } from "./app/useProjectLoading";
import { useMapExport } from "./app/useMapExport";
import { useDifficultyActions } from "./app/useDifficultyActions";
import { useTimelineEdits } from "./app/useTimelineEdits";
import { useEditHistory } from "./app/useEditHistory";
import { useNoteEditing } from "./app/useNoteEditing";
import { useCollabSession } from "./app/useCollabSession";
import { useAiModFixes } from "./app/useAiModFixes";
import { useAppSettings } from "./app/useAppSettings";
import {
  initialPlaytestState,
  usePlaytest,
  type PlaytestRuntimeState,
} from "./app/usePlaytest";
import { useFeatureFlags } from "./app/useFeatureFlags";
import { useMyPrivacy, useSocialPresence, useSocialRoute } from "./app/useSocial";
import { useMappingActivity } from "./app/useMappingActivity";
import { noteMappingEvent } from "./lib/mappingEvents";
import { OpenPlayerContext, type PlayerActions } from "./components/openPlayerContext";
import { parseSocialPath, type SocialRoute } from "./lib/socialRoute";
import { useAccountSettingsSync } from "./app/useAccountSettingsSync";
import {
  Suspense,
  useCallback,
  useDeferredValue,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { BackgroundScopeModal } from "./components/menus/BackgroundScopeModal";
import { ExportValidationModal } from "./components/menus/ExportValidationModal";
import { MapperNameModal } from "./components/menus/MapperNameModal";
import type { AiModReport, AiModIssue } from "./lib/aimod";
import { resnapNotes, countUnsnapped } from "./lib/snapCheck";
import { StartScreen } from "./components/StartScreen";
import { usePhoneViewport } from "./hooks/usePhoneViewport";
import { useMediaQuery } from "./hooks/useMediaQuery";
import { RotatePrompt } from "./components/mobile/RotatePrompt";
import { useOnlinePresence } from "./hooks/useOnlinePresence";
import { useOsuLive } from "./hooks/useOsuLive";
import { OsuOpenPrompt } from "./components/OsuOpenPrompt";
import {
  findSharedMapForProject,
  publishSharedMap,
  sharedMapUrl,
  slugFromPath,
  summarise as summariseSharedMap,
  type ProjectSharedMap,
} from "./lib/sharedMap";
import { renderShareCard } from "./lib/shareCard";
import { VersionHistoryModal } from "./components/menus/VersionHistoryModal";
import { batchApplyDifficulties, type BatchRequest } from "./lib/batchApply";
import { readExclusivePreference } from "./lib/nativeAudio";
import { ExitOutro } from "./components/ExitOutro";
import {
  canExitDesktop,
  exitAnimationMs,
  exitDesktopApp,
  OUTRO,
} from "./lib/desktopExit";
import { onQuitRequested, signalAppReady } from "./lib/displaySettings";
import { reduceMotion } from "./lib/performanceMode";
import { useMenuMusic } from "./hooks/useMenuMusic";
import { dialogIsOpen } from "./hooks/useDialog";
import type { AudioSeekTransition } from "./lib/audioSeek";
import { createEditorViewportChannel } from "./lib/editorViewport";
import {
  loadEditorWorkspace,
  CommentsPanel,
  PlaytestOverlay,
  PlaytestRunStats,
  TransportBar,
  SharedMapPage,
  SettingsModal,
  AppSettingsModal,
  SkinModal,
  DifficultyModal,
  TimingModal,
  SvModal,
  ToolsModal,
  MapCardModal,
  MapCardPrompt,
  AiModModal,
  WelcomeModal,
  SampleMapsModal,
  ImportModal,
  NewMapModal,
  PresetBrowserModal,
  PublishPresetModal,
  FeedbackModal,
  HistoryModal,
  ShareModal,
  PackBrowserModal,
  AutoTimePrompt,
  PackCreator,
  EditorLayoutOverlay,
  AudioSetupModal,
  loadExternalEdit,
  BackupsModal,
  AdminPanel,
  SocialOverlay,
  preloadLazyChunks,
  MemoizedManiaEditor,
  MemoizedBottomTimeline,
  MemoizedDifficultySidebar,
  DifficultyInfo,
  MemoizedPPCounter,
  MemoizedPlaytestNpsGraph,
  MemoizedMapOverview,
} from "./app/lazySurfaces";
import {
  hasDraggedFiles,
  isAudioFile,
  isImageFile,
  isOskFile,
  isOsuFile,
  isOszFile,
  isSingleChartFile,
  isSmFile,
  isTypingTarget,
  isVideoFile,
  loadFile,
  newLocalProjectId,
} from "./app/appUtils";
import type { BookmarkLoopState, ModalId, OsuEntry } from "./app/appTypes";
import { MusicNoteIcon, UserIcon } from "./components/ui/Icons";
import { difficultyRate } from "./lib/rateChange";
import type { EditorComment } from "./lib/commentLayout";
import { useProjectComments } from "./app/useProjectComments";
import type { CommentFocus } from "./components/comments/CommentsPanel";
import { KIND_STYLE } from "./components/comments/kindStyles";
import { systemKind } from "./lib/discussions";
import { CommentIcon } from "./components/ui/StartIcons";
import { HEADER_BADGE, HEADER_BADGE_QUIET, BadgeCount } from "./components/header/HeaderButtons";
import type { AiModFileFacts } from "./lib/aimodFiles";
import type { SampleFile } from "./lib/mapSamples";
import type { PatternNote } from "./lib/patterns";
import { computeStarRating, starRatingTimeline } from "./lib/starRating";
import { type AccessRole } from "./lib/collab";
import { type ValidationResult } from "./lib/validation";
import { Button, Field, NumberInput } from "./components/ui/Controls";
import { TimedNotification } from "./components/ui/TimedNotification";
import { pushClip } from "./lib/clipboardStore";
import { formatOsuTimestamp, type OsuTimestamp } from "./lib/osuTimestamp";
import { CommandPalette } from "./components/ui/CommandPalette";
import { VolumeRings, type VolumeMeter } from "./components/ui/VolumeRings";
import { SessionIntro } from "./components/ui/SessionIntro";
import type { SettingsTab } from "./components/menus/AppSettingsModal";
import { Menu } from "./components/ui/Menu";
import { Modal } from "./components/ui/Modal";
import { HoldConfirmDialog } from "./components/ui/HoldConfirmDialog";
import { isDesktopApp, isStandalone, setLaunchFileConsumer } from "./lib/pwa";
import { recordFeedbackExport } from "./lib/feedbackInvite";
import { useInstallAvailable } from "./lib/installPrompt";
import { osuStatus, type OsuStatus } from "./lib/osuDesktop";
import { watchLaunchFiles } from "./lib/desktopFiles";
import { displaySong } from "./lib/metadataDisplay";
import { clampHoldConfirmMs, clampParallaxStrength } from "./lib/interfaceFeel";
import { updatePresence } from "./lib/discordPresence";
import {
  checkDesktopUpdate,
  installDesktopUpdate,
  type DesktopUpdate,
} from "./lib/desktopUpdate";
import { usePwa } from "./hooks/usePwa";
import { LandingCopy } from "./components/LandingCopy";
import { DockFrame, type DockCornerSpec, type DockPanelSpec } from "./components/dock/DockFrame";
import { DockPanelIcon } from "./components/dock/dockIcons";
import {
  DEFAULT_CORNER_LAYOUT,
  DEFAULT_DOCK_LAYOUT,
  DOCK_CORNERS,
  locateCornerWidget,
  moveCornerWidget,
  sameCornerLayout,
  sameDockLayout,
  type CornerWidgetId,
  type DockEdge,
} from "./lib/editorDock";
import {
  CornerStacks,
  CornerWidget,
  type CornerHeights,
  type CornerSlots,
} from "./components/dock/CornerStacks";
import { applyTheme } from "./lib/theme";
import { openConversation } from "./lib/social";
import { InviteNotifications } from "./components/InviteNotifications";
import { playUiSound, preloadUiSounds } from "./lib/uiSounds";
import { useAuth } from "./lib/auth";
import { useLocale } from "./lib/i18n";
import {
  logAnalyticsEvent,
  setUsageStatsEnabled,
  trackAppOpened,
  trackDiscordPresenceVisit,
  trackMapping,
} from "./lib/analytics";
import { useAudio } from "./hooks/useAudio";
import { useWaveform } from "./hooks/useWaveform";
import { useHitsounds } from "./hooks/useHitsounds";
import { buildOsuFile } from "./lib/osuExport";
import { uniqueDifficultyName } from "./lib/rateChange";
import { ExternalEditModal } from "./components/menus/ExternalEditModal";
import { MALODY_MAX_KEYS, isQuaverKeyCount } from "./lib/formatLimits";
import { useSkillsetTimeline } from "./lib/msd/useMsd";
import { msdSupportsKeyCount } from "./lib/msd/minacalc";
import { SkillsetGraph } from "./components/SkillsetGraph";
import {
  SKILLSET_HORIZONTAL_HEIGHT,
  SKILLSET_VERTICAL_WIDTH,
} from "./lib/skillsetGraphSize";
import {
  PLAYHEAD_FROM_EDGE as PLAYTEST_HIT_LINE_FROM_EDGE,
  resolvePlayfieldLayout,
} from "./lib/playfieldGeometry";
import { phoneHudPatch, withPhoneHud, type PlayfieldBounds } from "./lib/hudLayout";
import { HudPreviewViewport } from "./components/HudPreviewViewport";
import { HudScrubber } from "./components/HudScrubber";
import {
  loadProject,
  saveVolume,
  loadVolume,
  saveViewPreferences,
  loadViewPreferences,
  projectStorageKey,
  type CloudCopyLink,
  type SavedProject,
} from "./lib/persistence";
import { cloudMapOf } from "./lib/cloudCopies";
import { type RecoveryChart, type RecoveryMedia } from "./lib/recovery";
import { useProjectRecovery } from "./hooks/useProjectRecovery";
import {
  DEFAULT_SONG_META,
  DEFAULT_VIEW,
  MAX_SCROLL_SPEED,
  MIN_SCROLL_SPEED,
  defaultTimingPoints,
  makeDifficulty,
  makeRedPoint,
  uid,
  type BackgroundScope,
  type Difficulty,
  type LoadedFile,
  type MapOverviewLayout,
  type SongMeta,
  type TimingPoint,
  type ViewState,
} from "./types";
import type { MapCardPresetOption } from "./lib/mapCard";
import { detectBpmFromBuffer, type BpmDetection } from "./lib/bpmDetect";
import { notesFollowingTiming, sortedPoints } from "./lib/timing";
import { hasSv } from "./lib/sv";
import { barlineTimes } from "./lib/barlines";
import { editorKeyLabel, normalizeEditorKeybinds } from "./lib/editorKeybinds";
import { MAX_UI_SCALE, MIN_UI_SCALE, uiScaleFromWheel } from "./lib/uiScale";
import { createWheelStepper, wheelInput } from "./lib/wheelSteps";
import { LOCAL_COMMENT_AUTHOR_ID } from "./lib/localComments";
import { OnScreenDisplay } from "./components/ui/OnScreenDisplay";
import { osdRange, osdToggle, type OsdNotice } from "./lib/osd";
import {
  MAX_PLAYFIELD_SCALE,
  MIN_PLAYFIELD_SCALE,
  playfieldScaleFromWheel,
  timelineZoomFromWheel,
  volumeFromWheel,
} from "./lib/altWheel";
import { type ProgressReport } from "./lib/progress";
import type { AutoTimeStatus } from "./components/AutoTimePrompt";
import { useMountedModals } from "./hooks/useMountedModals";
import { remapBookmarkLabels } from "./lib/bookmarks";

/** Lane width for the skin dialog's playfield, independent of the user's own. */
const SKIN_PREVIEW_SCALE = 0.7;
/** Trackpad pixels per Alt+wheel step (a zoom level, five percent of volume). */
const ALT_WHEEL_STEP_PX = 50;
/** How long editing has to pause before AiMod re-checks in the background. */
const AIMOD_BACKGROUND_DELAY_MS = 2000;

export default function App() {
  const {
    user: authUser,
    loading: authLoading,
    refresh: refreshAuth,
    login: authLogin,
    notice: authNotice,
    setBeforeLogin,
  } = useAuth();
  const { locale, setLocale, t } = useLocale();
  const [meta, setMeta] = useState<SongMeta>(DEFAULT_SONG_META);
  const [timingPoints, setTimingPoints] = useState<TimingPoint[]>(
    defaultTimingPoints,
  );
  const [difficulties, setDifficulties] = useState<Difficulty[]>(() => [
    makeDifficulty("Normal", 4),
  ]);
  const [activeId, setActiveId] = useState<string>(() => difficulties[0].id);
  const [view, setView] = useState<ViewState>(
    () => loadViewPreferences() ?? DEFAULT_VIEW,
  );
  const viewRef = useRef(view);
  viewRef.current = view;

  const [audioFiles, setAudioFiles] = useState<Record<string, LoadedFile>>({});
  const [bgFiles, setBgFiles] = useState<Record<string, LoadedFile>>({});
  const [videoFiles, setVideoFiles] = useState<Record<string, LoadedFile>>({});
  // What saves, uploads and AiMod see: a song, background or video no
  // difficulty uses any more stays above for undo but goes no further.
  const inUse = useFilesInUse(difficulties, audioFiles, bgFiles, videoFiles);
  const inUseRef = useRef(inUse);
  inUseRef.current = inUse;
  // The mapset's own hitsound samples, from an .osz; they play in place of
  // the skin's where osu! would.
  const [sampleFiles, setSampleFiles] = useState<Record<string, SampleFile>>({});
  const [pendingBgName, setPendingBgName] = useState<string | null>(null);
  const [mapCardStart, setMapCardStart] = useState<MapCardPresetOption | null>(null);
  const [mapCardOffer, setMapCardOffer] = useState<{
    target: string;
    open: boolean;
  } | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const dragDepthRef = useRef(0);
  const [invisibleMode, setInvisibleMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem("mania:invisible") === "1";
    } catch {
      return false;
    }
  });
  const toggleInvisibleMode = useCallback(() => {
    setInvisibleMode((v) => {
      const next = !v;
      try {
        localStorage.setItem("mania:invisible", next ? "1" : "0");
      } catch {
        // ignore storage failures (private mode etc.)
      }
      return next;
    });
  }, []);
  const [modal, setModal] = useState<ModalId>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<SettingsTab>("General");
  const [historyPanel, setHistoryPanel] = useState(false);
  const modalMounted = useMountedModals(modal);
  const [timingSelection, setTimingSelection] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const packCreatorEverOpenedRef = useRef(false);
  const adminEverOpenedRef = useRef(false);
  const [selectionRange, setSelectionRange] = useState<{
    start: number;
    end: number;
    count: number;
    ids: ReadonlySet<string>;
  } | null>(null);
  const {
    featureFlags,
    featureFlagsRef,
  } = useFeatureFlags();
  const {
    route: socialRoute,
    navigate: navigateSocial,
    close: closeSocial,
  } = useSocialRoute(featureFlags.social);
  // The overlay keeps showing its last view while it animates closed.
  const socialLastRouteRef = useRef<SocialRoute | null>(null);
  if (socialRoute) socialLastRouteRef.current = socialRoute;
  const socialShownRoute = socialRoute ?? socialLastRouteRef.current;
  const socialPendingRef = useRef<number | null>(null);
  const openSocialTarget = useCallback(
    (target: "profile" | "friends" | "messages" | "community") => {
      const me = authUserRef.current;
      if (target === "profile") {
        if (me) navigateSocial({ view: "profile", name: me.handle ?? me.username, tab: "overview" });
      } else if (target === "friends") {
        navigateSocial({
          view: "friends",
          tab: (socialPendingRef.current ?? 0) > 0 ? "pending" : "all",
        });
      } else if (target === "messages") {
        navigateSocial({ view: "messages", conversationId: null });
      } else {
        navigateSocial({ view: "community" });
      }
    },
    [navigateSocial],
  );
  const openPlayerProfile = useCallback(
    (username: string) => navigateSocial({ view: "profile", name: username, tab: "overview" }),
    [navigateSocial],
  );
  const playerActions = useMemo<PlayerActions>(
    () => ({
      openProfile: openPlayerProfile,
      // When a conversation can't be opened (their privacy settings, say),
      // their profile opens instead.
      openMessages: (userId, name) => {
        void openConversation(userId).then(
          (conversationId) => navigateSocial({ view: "messages", conversationId }),
          () => openPlayerProfile(name),
        );
      },
    }),
    [navigateSocial, openPlayerProfile],
  );
  const openSocialPath = useCallback(
    (path: string) => {
      const route = parseSocialPath(path);
      if (!route || !featureFlags.social) return false;
      navigateSocial(route);
      return true;
    },
    [featureFlags.social, navigateSocial],
  );
  const [packCreatorOpen, setPackCreatorOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const phoneViewport = usePhoneViewport();
  // Tablets get the desktop layout, but may have no keyboard to play with.
  const coarsePointer = useMediaQuery("(pointer: coarse)");
  const portrait = useMediaQuery("(orientation: portrait)");
  const [phoneMenuOpen, setPhoneMenuOpen] = useState(false);
  const [phonePanel, setPhonePanel] = useState<"difficulties" | "statistics" | "timeline" | null>(null);
  const [phoneTool, setPhoneTool] = useState<PhoneTool>("move");
  const [phoneFocus, setPhoneFocus] = useState(false);
  const phoneEditorRef = useRef<MobileEditorControls>(null);
  const [showHomeConfirm, setShowHomeConfirm] = useState(false);
  const [exitConfirm, setExitConfirm] = useState(false);
  const [pendingDeleteDiffIds, setPendingDeleteDiffIds] = useState<
    string[] | null
  >(null);
  const [projectStarted, setProjectStarted] = useState(false);
  const [zenMode, setZenMode] = useState(false);
  const [shortcutNotice, setShortcutNotice] = useState<
    (OsdNotice & { id: number }) | null
  >(null);
  const [volumeHudKey, setVolumeHudKey] = useState(0);
  /** The session intro is up, so the menu's song title waits for it. */
  const [introCovering, setIntroCovering] = useState(true);
  const {
    appSettings,
    appSettingsRef,
    outputVolume,
    preferOriginalMetadata,
    setAppSettings,
  } = useAppSettings();
  /** Shows the on-screen display: a setting with its new value, or a message. */
  const announceShortcut = useCallback((notice: OsdNotice | string) => {
    if (!appSettingsRef.current.shortcutNoticesEnabled) return;
    const body = typeof notice === "string" ? { label: notice } : notice;
    setShortcutNotice({ ...body, id: Date.now() + Math.random() });
    playUiSound("notice");
  }, [appSettingsRef]);
  const hideShortcutNotice = useCallback(() => setShortcutNotice(null), []);
  const openSettings = useCallback((tab: SettingsTab = "General") => {
    setSettingsTab(tab);
    setModal("settings");
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLocaleLowerCase() !== "k")
        return;
      event.preventDefault();
      event.stopPropagation();
      setPaletteOpen((value) => !value);
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, []);
  const [bgScope, setBgScope] = useState<BackgroundScope>("mapset");
  const [askBgScope, setAskBgScope] = useState(false);
  const [lnTicks, setLnTicks] = useState(1);
  const [importProblem, setImportProblem] = useState<ImportProblem | null>(null);
  const importError = importProblem?.message ?? null;
  const setImportError = useCallback<SetImportError>(
    (message, details) => setImportProblem(message ? { message, details } : null),
    [],
  );
  const [importNotice, setImportNotice] = useState<string | null>(null);
  const {
    live: osuLive,
    connectedAt: osuConnectedAt,
    acknowledge: acknowledgeOsu,
  } = useOsuLive(appSettings.osuListenerEnabled);
  const [osuApp, setOsuApp] = useState<OsuStatus | null>(null);
  const [desktopUpdate, setDesktopUpdate] = useState<DesktopUpdate | null>(null);
  const [updating, setUpdating] = useState(false);
  const [pendingImport, setPendingImport] = useState<File | null>(null);
  const [pendingOsuDiffs, setPendingOsuDiffs] = useState<OsuEntry[] | null>(
    null,
  );
  const [currentHitSound, setCurrentHitSound] = useState(0);
  const [currentSampleSet, setCurrentSampleSet] = useState(0);
  const [needsSongHint, setNeedsSongHint] = useState(false);
  const { updateReady: pwaUpdateReady, applyPendingUpdate } = usePwa();
  const [localProjectId, setLocalProjectId] = useState(newLocalProjectId);
  const [exportCheck, setExportCheck] = useState<{
    result: ValidationResult;
    target: string;
    run: () => void;
  } | null>(null);
  const [mapperPrompt, setMapperPrompt] = useState<{
    target: string;
    run: (songMeta: SongMeta) => void;
  } | null>(null);
  const [cloudProjectId, setCloudProjectId] = useState<string | null>(null);
  const [cloudOwnerId, setCloudOwnerId] = useState<string | null>(null);
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [publishPattern, setPublishPattern] = useState<PatternNote[] | null>(
    null,
  );
  const [publishKeyCount, setPublishKeyCount] = useState(4);
  const importStartedRef = useRef(false);

  const [myRole, setMyRole] = useState<AccessRole>(null);
  const cloudOwnerIdRef = useRef(cloudOwnerId);
  cloudOwnerIdRef.current = cloudOwnerId;
  const myRoleRef = useRef(myRole);
  myRoleRef.current = myRole;
  /** A cloud map's copy opened as a local map (signed out): its link, kept through its saves. */
  const keptCloudLinkRef = useRef<{ localId: string; link: CloudCopyLink } | null>(null);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [commentTimestamp, setCommentTimestamp] = useState<{ difficultyId: string; stamp: OsuTimestamp } | null>(null);
  const [commentFocus, setCommentFocus] = useState<CommentFocus | null>(null);
  const commentAuthor = useMemo(
    () => (authUser ? { id: authUser.id, username: authUser.username, osu_id: authUser.osu_id } : null),
    [authUser],
  );
  // A local map's comments stay on this device, posted as its own mapper.
  const localCommentAuthor = useMemo(
    () => ({
      id: LOCAL_COMMENT_AUTHOR_ID,
      username: authUser?.username ?? t("comments.localAuthor"),
      osu_id: authUser?.osu_id ?? null,
    }),
    [authUser, t],
  );
  const commentsMe = cloudProjectId ? commentAuthor : projectStarted ? localCommentAuthor : null;
  const commentsProjectId = cloudProjectId ?? (projectStarted ? localProjectId : null);
  // Kept live while the map is open, so the header and the panel's tab can
  // count what is new and still open with the panel closed.
  const projectComments = useProjectComments(
    commentsProjectId,
    commentsMe,
    cloudProjectId ? "cloud" : "local",
  );
  const commentsOwnerId = cloudProjectId ? cloudOwnerId : LOCAL_COMMENT_AUTHOR_ID;
  const commentsAvailable = !!commentsProjectId && !!commentsMe;
  const commentUnreadCount = projectComments.unreadCount;
  const commentOpenCount = projectComments.openCount;
  const [bookmarkLoop, setBookmarkLoop] = useState<BookmarkLoopState | null>(
    null,
  );
  const [referenceId, setReferenceId] = useState<string | null>(null);
  const [peerNotice, setPeerNotice] = useState<{
    key: number;
    text: string;
    avatar: string | null;
  } | null>(null);
  const active =
    difficulties.find((d) => d.id === activeId) ?? difficulties[0];
  const activeNotesRef = useRef(active.notes);
  activeNotesRef.current = active.notes;
  // The active difficulty's timeline discussions, in their kind's colour.
  const activeCommentMarkers = useMemo<(EditorComment & { color: string })[]>(
    () =>
      projectComments.threads
        // Both local and cloud projects can briefly retain the previous map's threads.
        .filter((th) => th.channel === "timeline" && th.root.project_id === commentsProjectId && th.root.difficulty_id === active.id)
        .map((th) => ({
          id: th.root.id,
          time_ms: th.root.time_ms ?? 0,
          resolved: th.root.resolved,
          body: th.root.body,
          author: th.root.author_username ?? t("comments.unknown"),
          replies: th.replies.filter((reply) => !systemKind(reply)),
          kind: th.kind,
          color: KIND_STYLE[th.kind].hex,
        })),
    [projectComments.threads, commentsProjectId, active.id, t],
  );
  const activeBookmarkLoop =
    bookmarkLoop?.diffId === active.id ? bookmarkLoop : null;
  const [playtest, setPlaytest] = useState<PlaytestRuntimeState>(
    initialPlaytestState,
  );
  const playtestRef = useRef(playtest);
  playtestRef.current = playtest;
  const playfieldBoundsRef = useRef<PlayfieldBounds | null>(null);
  // Where the skin draws its combo, hit burst and score, for the HUD editor.
  const skinHudBoxesRef = useRef<Partial<
    Record<"combo" | "judgement" | "accuracy", { x: number; y: number; width: number; height: number }>
  > | null>(null);
  // The editor's layout editor. Playtest has its own, driven by playtest.hudEditing.
  const [layoutEditing, setLayoutEditing] = useState(false);
  // The panel arranger (Appearance, or the command palette).
  const [panelsArranging, setPanelsArranging] = useState(false);
  // Centres the on-screen display over the playfield, near its top.
  const osdAnchor = useCallback(() => {
    const bounds = playfieldBoundsRef.current;
    const canvas = document.querySelector<HTMLCanvasElement>("[data-playfield-canvas]");
    if (!bounds || !canvas || !canvas.clientWidth) return null;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const scale = rect.width / canvas.clientWidth;
    return {
      x: rect.left + (bounds.left + bounds.width / 2) * scale,
      y: rect.top + rect.height * 0.18,
    };
  }, []);
  const difficultiesRef = useRef(difficulties);
  difficultiesRef.current = difficulties;
  const audioFilesRef = useRef(audioFiles);
  audioFilesRef.current = audioFiles;
  const bgFilesRef = useRef(bgFiles);
  bgFilesRef.current = bgFiles;
  const videoFilesRef = useRef(videoFiles);
  videoFilesRef.current = videoFiles;
  const sampleFilesRef = useRef(sampleFiles);
  sampleFilesRef.current = sampleFiles;
  const activeIdRef = useRef(activeId);
  activeIdRef.current = activeId;
  const metaRef = useRef(meta);
  metaRef.current = meta;
  const timingPointsRef = useRef(timingPoints);
  timingPointsRef.current = timingPoints;
  const authUserRef = useRef(authUser);
  authUserRef.current = authUser;
  useEffect(() => {
    if (!isDesktopApp()) return;
    let live = true;
    void osuStatus().then((status) => {
      if (live) setOsuApp(status);
    });
    void checkDesktopUpdate()
      .then((update) => {
        if (live) setDesktopUpdate(update);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    if (!isDesktopApp()) return;
    const timer = window.setTimeout(() => {
      void updatePresence({
        mode: appSettings.discordPresence,
        projectOpen: projectStarted,
        song: projectStarted ? displaySong(meta, preferOriginalMetadata) : null,
        difficulty: active?.name ?? null,
        keyCount: active?.keyCount ?? null,
        playtesting: playtest.active,
      }).catch(() => {});
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [
    appSettings.discordPresence,
    projectStarted,
    meta,
    preferOriginalMetadata,

    active?.name,
    active?.keyCount,
    playtest.active,
  ]);

  const applyDesktopUpdate = useCallback(() => {
    setUpdating(true);
    void installDesktopUpdate().catch((error: unknown) => {
      setUpdating(false);
      setImportError(
        error instanceof Error ? error.message : t("app.updateFailed"),
      );
    });
  }, [t, setImportError]);
  // Declared before the events below so a mapper who opted out sends none.
  useEffect(() => {
    setUsageStatsEnabled(appSettings.shareUsageStats !== false);
  }, [appSettings.shareUsageStats]);
  const appOpenLoggedRef = useRef(false);
  useEffect(() => {
    if (authLoading || appOpenLoggedRef.current) return;
    appOpenLoggedRef.current = true;
    void logAnalyticsEvent("app_opened", authUserRef.current?.id).catch(
      () => {},
    );
    trackAppOpened();
    trackDiscordPresenceVisit();
  }, [authLoading]);
  const {
    cloudSkins,
    cloudSkinsLoading,
    effectiveHitsounds,
    hitsoundSkin,
    hitsoundSkinSource,
    menuBackground,
    menuBackgroundBusy,
    menuBackgroundError,
    menuBackgroundUrl,
    onApplyLocalSkin,
    onApplyPresetSkin,
    onClearSkin,
    onDeleteCloudSkin,
    onDeleteLocalSkin,
    onDownloadCloudSkin,
    onRemoveMenuBackground,
    onSkinFile,
    onUploadCloudSkin,
    onUploadMenuBackground,
    onUseDefaultHitsounds,
    onUseSelectedHitsounds,
    onUseVisualHitsounds,
    setHitsoundSkinSource,
    skin,
    skinError,
    skinLibrary,
  } = useSkins({
    appSettings,
    authUser,
    authUserRef,
    setAppSettings,
    t,
  });

  const recoveryChart = useMemo<RecoveryChart>(
    () => ({ meta, timingPoints, difficulties, activeId, bgScope }),
    [meta, timingPoints, difficulties, activeId, bgScope],
  );
  const recoveryMedia = useMemo<RecoveryMedia>(
    () => ({
      audioFiles: Object.values(inUse.audio).map(({ name, blob }) => ({ name, blob })),
      backgroundFiles: Object.values(inUse.bg).map(({ name, blob }) => ({ name, blob })),
      videoFiles: Object.values(inUse.video).map(({ name, blob }) => ({ name, blob })),
      sampleFiles: Object.values(sampleFiles),
    }),
    [inUse, sampleFiles],
  );
  const {
    noteEdit: noteRecoveryEdit,
    saveToken: recoverySaveToken,
    markSaved: markRecoverySaved,
    backup: backupRecovery,
    flush: flushRecovery,
  } = useProjectRecovery({
    enabled: projectStarted,
    projectId: localProjectId,
    chart: recoveryChart,
    media: recoveryMedia,
    onClosedUnsaved: (title) =>
      setImportNotice(
        t("recovery.closedUnsaved", { title: title.trim() || t("app.unnamed") }),
      ),
  });
  const localProjectIdRef = useRef(localProjectId);
  localProjectIdRef.current = localProjectId;

  const audioFile = useMemo<LoadedFile | null>(() => {
    const named = active.audioFilename ? audioFiles[active.audioFilename] : null;
    if (named) return named;
    const all = Object.values(audioFiles);
    return all.length === 1 ? all[0] : null;
  }, [active.audioFilename, audioFiles]);

  const waveform = useWaveform(audioFile?.blob ?? null);
  const [exclusiveAudio, setExclusiveAudio] = useState(readExclusivePreference);
  const changeExclusiveAudio = useCallback((enabled: boolean) => {
    setExclusiveAudio(enabled);
    try { localStorage.setItem("cascade.audio.exclusive", String(enabled)); } catch { /* Session preference still applies. */ }
  }, []);
  // Rate difficulties keep the original audio file and are played faster or
  // slower; the hook re-scales the whole timeline around that.
  const activeRate = difficultyRate(active);
  const audio = useAudio(
    audioFile?.url ?? null,
    waveform ? waveform.duration * 1000 : null,
    waveform?.buffer ?? null,
    activeBookmarkLoop?.enabled
      ? {
          startMs: activeBookmarkLoop.startMs,
          endMs: activeBookmarkLoop.endMs,
          loop: true,
        }
      : {
          startMs: active.trimStartMs,
          endMs: active.trimEndMs,
          fadeInMs: active.fadeInMs,
          fadeOutMs: active.fadeOutMs,
        },
    activeRate,
    active.preservePitch === true,
    exclusiveAudio && modal !== "audioSetup" && projectStarted,
    outputVolume,
    appSettings.keepPitchWhenSlowed,
  );
  // Alt+wheel runs from a window listener mounted once, so it needs a live
  // handle on the controller rather than the render-time closure.
  const audioCtlRef = useRef(audio);
  audioCtlRef.current = audio;
  const currentTimeRef = useRef(audio.getCurrentTime());
  currentTimeRef.current = audio.getCurrentTime();
  const getCurrentTime = audio.getCurrentTime;
  const getVisualCurrentTime = audio.getVisualCurrentTime;
  const isVisualSeekActive = audio.isVisualSeekActive;
  const audioSeek = audio.seek;
  const smoothScrollingRef = useRef(appSettings.smoothScrolling);
  smoothScrollingRef.current = appSettings.smoothScrolling;
  const seekAudio = useCallback(
    (time: number, transition: AudioSeekTransition = "instant") =>
      audioSeek(
        time,
        smoothScrollingRef.current ? transition : "instant",
      ),
    [audioSeek],
  );
  const playAudio = audio.play;
  const pauseAudio = audio.pause;
  const toggleAudio = audio.toggle;
  const setAudioVolume = audio.setVolume;
  const setAudioPlaybackRate = audio.setPlaybackRate;
  const setAudioAmbientDucking = audio.setAmbientDucking;
  const cancelVisualSeek = audio.cancelVisualSeek;
  useEffect(() => {
    if (!appSettings.smoothScrolling) cancelVisualSeek();
  }, [appSettings.smoothScrolling, cancelVisualSeek]);
  const audioVolumeRef = useRef(audio.volume);
  audioVolumeRef.current = audio.volume;
  const toggleWaveformOverlay = useCallback(() => {
    setAppSettings((settings) => {
      const showWaveform = !settings.showWaveform;
      announceShortcut(
        osdToggle(t("osd.waveform"), showWaveform, [
          editorKeyLabel(editorKeybindsRef.current.waveformOverlay),
        ]),
      );
      return { ...settings, showWaveform };
    });
  }, [announceShortcut, t, setAppSettings]);

  useEffect(() => {
    if (!activeBookmarkLoop?.enabled) return;
    const current = getCurrentTime();
    if (
      current < activeBookmarkLoop.startMs ||
      current >= activeBookmarkLoop.endMs
    ) {
      seekAudio(activeBookmarkLoop.startMs);
    }
  }, [
    activeBookmarkLoop?.enabled,
    activeBookmarkLoop?.startMs,
    activeBookmarkLoop?.endMs,
    getCurrentTime,
    seekAudio,
  ]);

  const durationRef = useRef(audio.duration);
  durationRef.current = audio.duration;
  const sourceDurationRef = useRef(0);
  sourceDurationRef.current = audio.duration * audio.timeScale;
  // The skin dialog joins timing and sv in skipping the blur-and-duck
  // atmosphere: all three are watched while the song runs, and the skin one
  // previews the playfield itself, so dimming what it is showing — and
  // flipping that dim every time Space pauses — defeats the point.
  const modalAtmosphereOpen =
    (modal !== null && modal !== "timing" && modal !== "sv" && modal !== "skin") ||
    askBgScope ||
    pendingImport !== null ||
    exportCheck !== null ||
    mapperPrompt !== null ||
    showHomeConfirm ||
    pendingDeleteDiffIds !== null;
  const modalAtmosphereActive = modalAtmosphereOpen && audio.isPlaying;

  const { playNote: playtestHitsound } = useHitsounds(
    getCurrentTime,
    audio.isPlaying && !playtest.active,
    active.notes,
    active.timingPoints?.length ? active.timingPoints : timingPoints,
    appSettings.hitsoundVolume * outputVolume,
    appSettings.hitsoundsEnabled,
    modalAtmosphereActive,
    effectiveHitsounds,
    audio.duration > 0,
    sampleFiles,
  );

  const noop = useCallback(() => {}, []);
  const audioDuration = audio.duration;
  const {
    announceAssetChange,
    announceCloudSave,
    applyingRemoteRef,
    assetAttemptsRef,
    canEdit,
    canEditRef,
    cloudProjectIdRef,
    cloudSync,
    collab,
    collabRef,
    commitDiffFields,
    commitNoteOp,
    flushPendingCloudSave,
    liveEnabled,
    localEditVersionRef,
    markStructural,
    opRedoRef,
    opUndoRef,
    pendingDocSyncRef,
    pendingSeekRef,
    publishedAssetBlobsRef,
    sessionActiveRef,
    updateMeta,
  } = useCollabSession({
    activeId,
    activeIdRef,
    audioDuration,
    audioFiles: inUse.audio,
    authUser,
    authUserRef,
    backupRecovery,
    bgFiles: inUse.bg,
    bgScope,
    cloudOwnerId,
    cloudProjectId,
    currentTimeRef,
    difficulties,
    difficultiesRef,
    invisibleMode,
    localProjectIdRef,
    markRecoverySaved,
    meta,
    metaRef,
    myRole,
    noteRecoveryEdit,
    playtest,
    recoverySaveToken,
    seekAudio,
    setActiveId,
    setAudioFiles,
    setBgFiles,
    setCloudError,
    setDifficulties,
    setMeta,
    setMyRole,
    setPeerNotice,
    setTimingPoints,
    t,
    timingPoints,
    timingPointsRef,
    view,
  });

  // Alt+wheel adjusts whichever volume ring was last hovered, Master by default.
  const volumeTargetRef = useRef<VolumeMeter>("master");
  const [volumeTarget, setVolumeTarget] = useState<VolumeMeter>("master");
  const selectVolumeMeter = useCallback((meter: VolumeMeter) => {
    volumeTargetRef.current = meter;
    setVolumeTarget(meter);
  }, []);
  const resetVolumeMeter = useCallback(
    () => selectVolumeMeter("master"),
    [selectVolumeMeter],
  );
  const adjustVolumeMeter = useCallback(
    (meter: VolumeMeter, deltaY: number, steps = 1) => {
      if (meter === "music") {
        const controller = audioCtlRef.current;
        controller.setVolume(volumeFromWheel(controller.getVolume(), deltaY, steps));
      } else {
        const key = meter === "master" ? "masterVolume" : "hitsoundVolume";
        setAppSettings((settings) => ({
          ...settings,
          [key]: volumeFromWheel(settings[key], deltaY, steps),
        }));
      }
      setVolumeHudKey((value) => value + 1);
    },
    [setAppSettings],
  );

  useEffect(() => {
    const onContextMenu = (e: MouseEvent) => e.preventDefault();
    // A wheel notch is one step; a trackpad's swipe is added up into steps.
    const altStepper = createWheelStepper();
    const onWheel = (e: WheelEvent) => {
      if (e.altKey) {
        e.preventDefault();
        const signed = altStepper.take(wheelInput(e), ALT_WHEEL_STEP_PX);
        if (signed !== 0) {
          // The helpers read the direction from a delta's sign.
          const deltaY = signed;
          const steps = Math.abs(signed);
          const action = appSettingsRef.current.altWheelAction;
          if (action === "timelineZoom") {
            setView((current) => {
              const scrollSpeed = timelineZoomFromWheel(current.scrollSpeed, deltaY, steps);
              announceShortcut(
                osdRange(t("osd.timelineZoom"), String(scrollSpeed), scrollSpeed, MIN_SCROLL_SPEED, MAX_SCROLL_SPEED, ["Alt", t("osd.wheel")]),
              );
              return { ...current, scrollSpeed };
            });
          } else if (action === "playfieldScale") {
            setAppSettings((settings) => {
              const playfieldScale = playfieldScaleFromWheel(
                settings.playfieldScale,
                deltaY,
                steps,
              );
              announceShortcut(
                osdRange(t("osd.playfieldSize"), `${Math.round(playfieldScale * 100)}%`, playfieldScale, MIN_PLAYFIELD_SCALE, MAX_PLAYFIELD_SCALE, ["Alt", t("osd.wheel")]),
              );
              return { ...settings, playfieldScale };
            });
          } else if (action === "volume") {
            adjustVolumeMeter(volumeTargetRef.current, deltaY, steps);
          } else {
            setAppSettings((settings) => {
              const uiScale = uiScaleFromWheel(settings.uiScale, deltaY, steps);
              announceShortcut(
                osdRange(t("osd.interfaceSize"), `${Math.round(uiScale * 100)}%`, uiScale, MIN_UI_SCALE, MAX_UI_SCALE, ["Alt", t("osd.wheel")]),
              );
              return { ...settings, uiScale };
            });
          }
        }
      } else if (e.ctrlKey || e.metaKey) e.preventDefault();
    };
    window.addEventListener("contextmenu", onContextMenu);
    window.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      window.removeEventListener("contextmenu", onContextMenu);
      window.removeEventListener("wheel", onWheel);
    };
  }, [adjustVolumeMeter, announceShortcut, t, appSettingsRef, setAppSettings]);

  const activeBg = active.backgroundFilename ? bgFiles[active.backgroundFilename] ?? null : null;
  const activeVideo = active.videoFilename ? videoFiles[active.videoFilename] ?? null : null;

  const activeTimingPoints =
    active.timingPoints?.length ? active.timingPoints : timingPoints;
  const toggleSkillsetGraphCollapsed = useCallback(
    () =>
      setAppSettings((s) => ({
        ...s,
        skillsetGraphCollapsed: !s.skillsetGraphCollapsed,
      })),
    [setAppSettings],
  );
  const skillsetTimeline = useSkillsetTimeline(
    active.notes,
    active.keyCount,
    appSettings.showSkillsetGraph,
  );
  // The playfield's corner stacks (CornerStacks), and how tall each has grown.
  const [cornerSlots, setCornerSlots] = useState<CornerSlots | null>(null);
  const [cornerHeights, setCornerHeights] = useState<CornerHeights>({
    "top-left": 0,
    "top-right": 0,
    "bottom-left": 0,
    "bottom-right": 0,
  });
  const onCornerHeights = useCallback(
    (heights: CornerHeights) =>
      setCornerHeights((prev) =>
        DOCK_CORNERS.every((corner) => prev[corner] === heights[corner]) ? prev : heights,
      ),
    [],
  );
  const setSkillsetGraphMode = useCallback(
    (mode: "msd" | "stars") =>
      setAppSettings((s) => ({ ...s, skillsetGraphMode: mode, skillsetGraphSwapSeen: true })),
    [setAppSettings],
  );
  // The star rating graph follows edits a beat behind, so typing stays instant on big maps.
  const starGraphNotes = useDeferredValue(active.notes);
  const starTimeline = useMemo(
    () =>
      appSettings.showSkillsetGraph
        ? starRatingTimeline(starGraphNotes, active.keyCount)
        : null,
    [appSettings.showSkillsetGraph, starGraphNotes, active.keyCount],
  );

  const [autoTimeOpen, setAutoTimeOpen] = useState(false);
  const [autoTimeStatus, setAutoTimeStatus] = useState<AutoTimeStatus>("idle");
  const [autoTimeResult, setAutoTimeResult] = useState<BpmDetection | null>(
    null,
  );
  const modalRef = useRef<ModalId>(null);
  modalRef.current = modal;
  const editorKeybinds = useMemo(
    () => normalizeEditorKeybinds(appSettings.editorKeybinds),
    [appSettings.editorKeybinds],
  );
  const editorKeybindsRef = useRef(editorKeybinds);
  editorKeybindsRef.current = editorKeybinds;
  const projectStartedRef = useRef(false);
  projectStartedRef.current = projectStarted;
  const {
    activeSkin,
    osuLayoutActive,
    skipPlaytestIntro,
    autoplaySummary,
    exitPlaytest,
    heldPlaytestKeys,
    playtestDroppedView,
    playtestGameplayTime,
    playtestHiddenView,
    playtestHoldingView,
    playtestLook,
    playtestPressedColumnsRef,
    playtestRate,
    playtestRunNotes,
    playtestScore,
    playtestSettings,
    playtestWindows,
    pausePlaytest,
    restartPlaytest,
    resumePlaytest,
    skillProfile,
    startPlaytest,
    togglePlaytestPause,
    toggleAutoplay,
    pressTouch,
    releaseTouch,
  } = usePlaytest({
    active,
    activeNotesRef,
    announceShortcut,
    appSettings,
    audio,
    audioFile,
    authUserRef,
    editorKeybindsRef,
    featureFlagsRef,
    getCurrentTime,
    modalRef,
    openSettings,
    pauseAudio,
    playAudio,
    playtest,
    playtestHitsound,
    playtestRef,
    projectStarted,
    seekAudio,
    setAppSettings,
    setAudioPlaybackRate,
    setCommentsOpen,
    setModal,
    setPlaytest,
    skin,
    skinLibrary,
    t,
  });

  // A phone keeps its own, sparer HUD; see PHONE_HUD_DEFAULTS.
  const hudSettings = useMemo(
    () => (phoneViewport ? withPhoneHud(playtestSettings) : playtestSettings),
    [phoneViewport, playtestSettings],
  );

  // Phones play a playtest sideways, as osu!lazer does. Held upright, the run
  // waits paused behind a prompt and goes on, after the countdown, once the
  // phone is turned. Playing upright anyway stops the asking for the session.
  const [playUpright, setPlayUpright] = useState(false);
  const askToRotate =
    projectStarted &&
    phoneViewport &&
    portrait &&
    !playUpright &&
    playtest.active &&
    !playtest.hudEditing &&
    !playtest.ended;
  const heldForRotateRef = useRef(false);
  useEffect(() => {
    if (askToRotate) {
      if (!playtestRef.current.paused) {
        heldForRotateRef.current = true;
        pausePlaytest();
      }
      return;
    }
    if (!heldForRotateRef.current) return;
    heldForRotateRef.current = false;
    if (playtestRef.current.active && playtestRef.current.paused) resumePlaytest();
  }, [askToRotate, pausePlaytest, resumePlaytest]);

  const eligibleRefs = useMemo(() => {
    const resolve = (d: Difficulty): string | null => {
      if (d.audioFilename && audioFiles[d.audioFilename]) return d.audioFilename;
      const names = Object.keys(audioFiles);
      return names.length === 1 ? names[0] : null;
    };
    const act = difficulties.find((d) => d.id === activeId) ?? difficulties[0];
    const activeAudio = act ? resolve(act) : null;
    if (!act || !activeAudio) return [];
    return difficulties
      .filter((d) => d.id !== act.id && resolve(d) === activeAudio)
      .map((d) => ({ d, star: computeStarRating(d.notes, d.keyCount) }))
      .sort((a, b) => a.star - b.star)
      .map((x) => x.d);
  }, [difficulties, activeId, audioFiles]);
  const referenceDiff =
    !playtest.active && referenceId && referenceId !== active.id
      ? (eligibleRefs.find((d) => d.id === referenceId) ?? null)
      : null;
  const referenceTimingPoints =
    referenceDiff && referenceDiff.timingPoints?.length
      ? referenceDiff.timingPoints
      : timingPoints;
  const referenceSkin = referenceDiff
    ? (skin?.keymodes[referenceDiff.keyCount] ?? null)
    : null;
  const totalNotes = difficulties.reduce((s, d) => s + d.notes.length, 0);
  const hasProject = projectStarted;
  const previousProjectRef = useRef(hasProject);
  const [sceneEntering, setSceneEntering] = useState(false);
  useLayoutEffect(() => {
    const wasOpen = previousProjectRef.current;
    previousProjectRef.current = hasProject;
    if (wasOpen || !hasProject) return;
    setSceneEntering(true);
    const timer = window.setTimeout(() => setSceneEntering(false), 560);
    return () => window.clearTimeout(timer);
  }, [hasProject]);
  const firstDifficulty = difficulties[0];
  const firstDifficultyTiming = firstDifficulty?.timingPoints[0];
  const hasDefaultDifficulty =
    difficulties.length === 1 &&
    firstDifficulty?.name === "Normal" &&
    firstDifficulty?.keyCount === 4 &&
    firstDifficulty?.hpDrainRate === 7 &&
    firstDifficulty?.overallDifficulty === 7 &&
    firstDifficulty?.previewTime === -1 &&
    firstDifficulty?.notes.length === 0 &&
    !firstDifficulty?.audioFilename &&
    !firstDifficulty?.backgroundFilename &&
    firstDifficulty?.timingPoints.length === 1 &&
    firstDifficultyTiming?.time === 0 &&
    firstDifficultyTiming?.uninherited === true &&
    firstDifficultyTiming?.bpm === 120;
  const hasProjectContent =
    Object.keys(audioFiles).length > 0 ||
    Object.keys(bgFiles).length > 0 ||
    Object.keys(videoFiles).length > 0 ||
    totalNotes > 0 ||
    meta.title !== DEFAULT_SONG_META.title ||
    meta.artist !== DEFAULT_SONG_META.artist ||
    meta.creator !== DEFAULT_SONG_META.creator ||
    Boolean(meta.titleUnicode) ||
    Boolean(meta.artistUnicode) ||
    Boolean(meta.source) ||
    Boolean(meta.tags) ||
    timingPoints.length !== 1 ||
    timingPoints[0]?.bpm !== 120 ||
    !hasDefaultDifficulty;
  const showChrome = hasProject && !zenMode && !playtest.active;
  useLayoutEffect(() => applyTheme(appSettings.theme), [appSettings.theme]);
  // Arranging and the playfield layout editor take turns.
  useEffect(() => {
    if (panelsArranging) setLayoutEditing(false);
  }, [panelsArranging]);
  useEffect(() => {
    if (layoutEditing) setPanelsArranging(false);
  }, [layoutEditing]);
  useEffect(() => {
    if (!hasProject) setPanelsArranging(false);
  }, [hasProject]);
  // A floating desktop tool: the phone layout keeps its screen for the chart,
  // and the layout editor wants the playfield clear.
  const mapOverviewShown =
    showChrome && !phoneViewport && !layoutEditing && appSettings.showMapOverview;
  // Carries the playfield's visible range to the overview each frame.
  const [editorViewport] = useState(createEditorViewportChannel);
  const patchMapOverview = useCallback(
    (patch: Partial<MapOverviewLayout>) =>
      setAppSettings((s) => ({ ...s, mapOverview: { ...s.mapOverview, ...patch } })),
    [setAppSettings],
  );
  const closeMapOverview = useCallback(
    () => setAppSettings((s) => ({ ...s, showMapOverview: false })),
    [setAppSettings],
  );
  const diffPanelOpen = appSettings.difficultyPanelOpen !== false;
  const showChromeRef = useRef(showChrome);
  showChromeRef.current = showChrome;
  // During a run the playfield draws on the gameplay clock, the same one the
  // judge uses, so a note is on the line exactly when it is on time.
  const playtestActive = playtest.active;
  const getEditorCurrentTime = useCallback(
    () => (playtestActive ? playtestGameplayTime() : getCurrentTime()),
    [getCurrentTime, playtestActive, playtestGameplayTime],
  );
  const getEditorVisualCurrentTime = useCallback(
    (frameNow?: number) =>
      playtestActive ? playtestGameplayTime() : getVisualCurrentTime(frameNow),
    [getVisualCurrentTime, playtestActive, playtestGameplayTime],
  );
  const playfieldLayout = useMemo(
    () =>
      resolvePlayfieldLayout({
        settings: appSettings,
        view,
        playtest: playtestSettings,
        playtestActive: playtest.active,
        rate: playtestRate,
      }),
    [appSettings, view, playtestSettings, playtest.active, playtestRate],
  );
  const editorView = useMemo(
    () => ({ ...view, scrollSpeed: playfieldLayout.scrollSpeed }),
    [view, playfieldLayout.scrollSpeed],
  );
  // A skin with UpsideDown: 1 always plays upside down in osu!, so a run in
  // osu! skin layout does too.
  const playfieldUpscroll =
    appSettings.upscroll || (osuLayoutActive && activeSkin?.assets.config.upsideDown === true);
  // Bar lines, which a skinned run draws as osu! does.
  const playtestBarlines = useMemo(
    () => (playtest.active && activeSkin ? barlineTimes(activeTimingPoints, active.notes) : undefined),
    [playtest.active, activeSkin, activeTimingPoints, active.notes],
  );
  const osuHud = useMemo(
    () => ({
      combo: hudSettings.showCombo,
      judgement: hudSettings.showJudgements,
      score: hudSettings.showAccuracy,
      health: true,
    }),
    [hudSettings.showCombo, hudSettings.showJudgements, hudSettings.showAccuracy],
  );

  const onAudioFile = useCallback(
    (file: File) => {
      setProjectStarted(true);
      void loadFile(file).then((loaded) => {
        setAudioFiles((prev) => {
          const existing = prev[loaded.name];
          if (existing) URL.revokeObjectURL(existing.url);
          return { ...prev, [loaded.name]: loaded };
        });
        markStructural();
        announceAssetChange("changed the audio");
        setDifficulties((prev) =>
          prev.map((d) =>
            d.id === activeId || !d.audioFilename
              ? { ...d, audioFilename: loaded.name }
              : d,
          ),
        );
      });
    },
    [activeId, markStructural, announceAssetChange],
  );

  // A song already in the map, put on the open difficulty from Map Settings.
  const onUseSong = useCallback(
    (name: string) => {
      if (!canEditRef.current || !audioFilesRef.current[name]) return;
      markStructural();
      announceAssetChange("changed the audio");
      setDifficulties((prev) =>
        prev.map((d) => (d.id === activeId ? { ...d, audioFilename: name } : d)),
      );
    },
    [activeId, markStructural, announceAssetChange, canEditRef],
  );

  // A background already in the map, put on the open difficulty from Map
  // Settings: a new difficulty can share the set's image without the file.
  const onUseBackground = useCallback(
    (name: string) => {
      if (!canEditRef.current || !bgFilesRef.current[name]) return;
      markStructural();
      announceAssetChange("changed the background");
      setDifficulties((prev) =>
        prev.map((d) => (d.id === activeId ? { ...d, backgroundFilename: name } : d)),
      );
    },
    [activeId, markStructural, announceAssetChange, canEditRef],
  );

  // Only a file no difficulty uses can go: it was never going to be saved.
  const onRemoveFile = useCallback((kind: "audio" | "bg", name: string) => {
    const used = kind === "audio" ? inUseRef.current.audio : inUseRef.current.bg;
    if (used[name]) return;
    const setFiles = kind === "audio" ? setAudioFiles : setBgFiles;
    setFiles((prev) => {
      if (!prev[name]) return prev;
      const next = { ...prev };
      URL.revokeObjectURL(next[name].url);
      delete next[name];
      return next;
    });
  }, []);

  const onBackgroundFile = useCallback((file: File) => {
    setProjectStarted(true);
    void loadFile(file).then((loaded) => {
      setBgFiles((prev) => {
        if (prev[loaded.name]) URL.revokeObjectURL(prev[loaded.name].url);
        return { ...prev, [loaded.name]: loaded };
      });
      setPendingBgName(loaded.name);
      setAskBgScope(true);
    });
  }, []);

  const onVideoFile = useCallback((file: File) => {
    setProjectStarted(true);
    void loadFile(file).then((loaded) => {
      setVideoFiles((prev) => {
        if (prev[loaded.name]) URL.revokeObjectURL(prev[loaded.name].url);
        return { ...prev, [loaded.name]: loaded };
      });
      markStructural();
      setDifficulties((prev) =>
        prev.map((d) => ({ ...d, videoFilename: loaded.name })),
      );
    });
  }, [markStructural]);

  const onClearVideo = useCallback(() => {
    const videoName = active.videoFilename;
    if (!videoName) return;
    markStructural();
    setDifficulties((prev) =>
      prev.map((d) =>
        d.videoFilename === videoName
          ? { ...d, videoFilename: undefined, videoOffsetMs: undefined }
          : d,
      ),
    );
    setVideoFiles((prev) => {
      const next = { ...prev };
      if (next[videoName]) URL.revokeObjectURL(next[videoName].url);
      delete next[videoName];
      return next;
    });
  }, [active.videoFilename, markStructural]);

  const onVideoOffsetMs = useCallback((ms: number) => {
    const videoName = active.videoFilename;
    if (!videoName) return;
    markStructural();
    setDifficulties((prev) =>
      prev.map((d) =>
        d.videoFilename === videoName
          ? { ...d, videoOffsetMs: ms || undefined }
          : d,
      ),
    );
  }, [active.videoFilename, markStructural]);

  const onClearBackground = useCallback(() => {
    const bgName = active.backgroundFilename;
    if (!bgName) return;
    markStructural();
    announceAssetChange("removed the background");
    setDifficulties((prev) => {
      const updated = prev.map((d) =>
        (bgScope === "mapset" || d.id === activeId) && d.backgroundFilename === bgName
          ? { ...d, backgroundFilename: undefined }
          : d,
      );
      if (!updated.some((d) => d.backgroundFilename === bgName)) {
        setBgFiles((prev2) => {
          const next = { ...prev2 };
          if (next[bgName]) URL.revokeObjectURL(next[bgName].url);
          delete next[bgName];
          return next;
        });
      }
      return updated;
    });
  }, [
    active.backgroundFilename,
    activeId,
    bgScope,
    markStructural,
    announceAssetChange,
  ]);

  const [sharedSlug, setSharedSlug] = useState<string | null>(() =>
    typeof location === "undefined" ? null : slugFromPath(location.pathname),
  );

  // Phones never open the radial start menu, so without the phone clause the
  // header — and with it sign-in, the account menu and the admin panel —
  // would be unreachable on mobile. The shared-map page draws its own
  // Cascade header, so the floating one would collide with it there.
  // A playtest run shows only the playfield and its HUD, as a game would;
  // Esc opens the pause menu for everything else.
  const showHeader =
    !zenMode &&
    !playtest.active &&
    (hasProject || menuOpen || (phoneViewport && !sharedSlug));

  const [publicMap, setPublicMap] = useState<ProjectSharedMap | null>(null);
  const publicMapRef = useRef(publicMap);
  publicMapRef.current = publicMap;

  useEffect(() => {
    setPublicMap(null);
  }, [cloudProjectId]);

  useEffect(() => {
    if (modal !== "share" || !cloudProjectId) return;
    let cancelled = false;
    findSharedMapForProject(cloudProjectId)
      .then((found) => {
        if (!cancelled && found) setPublicMap(found);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [modal, cloudProjectId]);

  /** Publishes the map to its public link; with `update`, the link it already has takes this version. */
  const publishCurrentMap = useCallback(async (update = false): Promise<string> => {
    const owner = authUserRef.current;
    if (!owner) throw new Error(t("app.publishSignIn"));
    const projectId = cloudProjectIdRef.current;
    if (!projectId) {
      throw new Error(t("app.publishSaveFirst"));
    }
    const data = {
      meta: metaRef.current,
      timingPoints: timingPointsRef.current,
      difficulties: difficultiesRef.current,
    };
    const referencedAudioNames = new Set(
      data.difficulties.flatMap((difficulty) =>
        difficulty.audioFilename ? [difficulty.audioFilename] : [],
      ),
    );
    const missingAudioName = [...referencedAudioNames].find(
      (name) => !audioFilesRef.current[name],
    );
    if (missingAudioName) {
      throw new Error(t("app.publishMissingAudio", { name: missingAudioName }));
    }
    let sharedAudioFiles = [...referencedAudioNames].flatMap((name) => {
      const file = audioFilesRef.current[name];
      return file ? [{ name: file.name, blob: file.blob }] : [];
    });
    if (!sharedAudioFiles.length) {
      const available = Object.values(audioFilesRef.current);
      if (available.length === 1) {
        sharedAudioFiles = [{ name: available[0].name, blob: available[0].blob }];
      }
    }
    const bgName = data.difficulties.find((d) => d.backgroundFilename)
      ?.backgroundFilename;
    const bgFile = bgName ? bgFilesRef.current[bgName] : null;

    const summary = summariseSharedMap(data);
    const card = await renderShareCard({
      title: data.meta.title,
      artist: data.meta.artist,
      creator: data.meta.creator,
      keyCounts: summary.keyCounts,
      starRating: summary.starRating,
      lengthMs: summary.lengthMs,
      bpm: summary.bpm,
      noteCount: summary.noteCount,
      backgroundUrl: bgFile?.url ?? null,
    }).catch(() => null);

    const previewDifficulty = data.difficulties.find((d) => d.notes.length);
    const slug = await publishSharedMap({
      ownerId: owner.id,
      projectId,
      data,
      audioFiles: sharedAudioFiles,
      previewAudioName: previewDifficulty?.audioFilename ?? null,
      background: bgFile ? { name: bgFile.name, blob: bgFile.blob } : null,
      card,
      slug: update ? publicMapRef.current?.slug : null,
    });
    setPublicMap({ slug, updatedAt: new Date().toISOString() });
    return sharedMapUrl(slug);
  }, [t, cloudProjectIdRef]);
  const [importingMap, setImportingMap] = useState(false);
  useEffect(() => {
    if (importingMap) void loadEditorWorkspace();
  }, [importingMap]);
  // Long jobs report a 0-1 ratio plus a label so the loader can say what it is
  // actually doing instead of spinning indefinitely.
  const [importProgress, setImportProgress] = useState<ProgressReport | null>(
    null,
  );

  const patchDifficulty = useCallback(
    (id: string, patch: Partial<Difficulty>) => {
      if (!canEditRef.current) return;
      markStructural();
      setDifficulties((prev) =>
        prev.map((d) => {
          if (d.id !== id) return d;
          const next = { ...d, ...patch };
          if (patch.keyCount !== undefined) {
            next.notes = next.notes.filter((n) => n.column < next.keyCount);
          }
          return next;
        }),
      );
    },
    [markStructural, canEditRef],
  );

  const applyTimingPoints = useCallback(
    (points: TimingPoint[]) => {
      if (!appSettingsRef.current.moveNotesWithTiming) {
        patchDifficulty(activeIdRef.current, { timingPoints: points });
        return;
      }
      if (!canEditRef.current) return;
      const id = activeIdRef.current;
      markStructural();
      setDifficulties((prev) =>
        prev.map((d) =>
          d.id === id
            ? {
                ...d,
                timingPoints: points,
                notes: notesFollowingTiming(
                  d.notes,
                  d.timingPoints?.length ? d.timingPoints : timingPointsRef.current,
                  points,
                ),
              }
            : d,
        ),
      );
    },
    [patchDifficulty, markStructural, appSettingsRef, canEditRef],
  );

  const [externalEdit, setExternalEdit] = useState<{
    path: string;
    diffId: string;
    name: string;
  } | null>(null);
  const [externalEditBusy, setExternalEditBusy] = useState(false);
  const [externalEditError, setExternalEditError] = useState<string | null>(null);

  const beginExternalEdit = useCallback(async () => {
    if (!canEditRef.current || !isDesktopApp()) return;
    const { startExternalEdit, showExternalEdit } = await loadExternalEdit();
    const d = difficultiesRef.current.find((x) => x.id === activeIdRef.current);
    if (!d) return;
    let text: string;
    try {
      text = buildOsuFile({
        meta: metaRef.current,
        difficulty: d,
        timingPoints: d.timingPoints.length ? d.timingPoints : timingPointsRef.current,
        audioFilename:
          d.audioFilename ?? Object.keys(audioFilesRef.current)[0] ?? "audio.mp3",
        backgroundFilename: d.backgroundFilename,
        videoFilename: d.videoFilename,
        videoOffsetMs: d.videoOffsetMs,
        // The file comes back in, so it must not pick up the export watermark.
        cascadeTag: false,
      });
    } catch (err) {
      setImportError(err instanceof Error ? err.message : String(err));
      return;
    }
    setExternalEditError(null);
    let path: string;
    try {
      path = await startExternalEdit(d.name, text);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : String(err));
      return;
    }
    setExternalEdit({ path, diffId: d.id, name: d.name });
    try {
      await showExternalEdit(path, false);
    } catch (err) {
      setExternalEditError(err instanceof Error ? err.message : String(err));
    }
  }, [canEditRef, setImportError]);

  const showExternalFile = useCallback(
    async (inFolder: boolean) => {
      if (!externalEdit) return;
      setExternalEditError(null);
      try {
        const { showExternalEdit } = await loadExternalEdit();
        await showExternalEdit(externalEdit.path, inFolder);
      } catch (err) {
        setExternalEditError(err instanceof Error ? err.message : String(err));
      }
    },
    [externalEdit],
  );

  const applyExternalEdit = useCallback(async () => {
    const session = externalEdit;
    if (!session) return;
    setExternalEditBusy(true);
    setExternalEditError(null);
    try {
      if (!canEditRef.current) throw new Error(t("app.noEditAccess"));
      const { applyExternalOsu, finishExternalEdit, readExternalEdit } =
        await loadExternalEdit();
      const text = await readExternalEdit(session.path);
      const current = difficultiesRef.current.find((d) => d.id === session.diffId);
      if (!current) throw new Error(t("externalEdit.diffGone"));
      const result = applyExternalOsu(current, metaRef.current, timingPointsRef.current, text, {
        audio: Object.keys(audioFilesRef.current),
        backgrounds: Object.keys(bgFilesRef.current),
        videos: Object.keys(videoFilesRef.current),
      });
      const otherNames = difficultiesRef.current
        .filter((d) => d.id !== current.id)
        .map((d) => d.name);
      const difficulty = {
        ...result.difficulty,
        name: uniqueDifficultyName(result.difficulty.name, otherNames),
      };
      await backupRecovery("before-external-edit");
      markStructural();
      setMeta(result.meta);
      setDifficulties((prev) => prev.map((d) => (d.id === current.id ? difficulty : d)));
      void finishExternalEdit(session.path);
      setExternalEdit(null);
      setImportNotice(t("externalEdit.applied", { name: difficulty.name }));
    } catch (err) {
      setExternalEditError(err instanceof Error ? err.message : String(err));
    } finally {
      setExternalEditBusy(false);
    }
  }, [backupRecovery, externalEdit, markStructural, t, canEditRef]);

  const discardExternalEdit = useCallback(() => {
    if (externalEdit) {
      void loadExternalEdit().then(({ finishExternalEdit }) =>
        finishExternalEdit(externalEdit.path),
      );
    }
    setExternalEdit(null);
    setExternalEditError(null);
  }, [externalEdit]);

  const applyBatch = useCallback((request: BatchRequest) => {
    if (!canEditRef.current) return;
    markStructural();
    if (request.meta) setMeta(request.meta);
    setDifficulties(prev => batchApplyDifficulties(prev, request, timingPoints));
  }, [markStructural, timingPoints, canEditRef]);

  const shiftTimingMarkers = useCallback(
    (deltaMs: number) => {
      if (!deltaMs || !canEditRef.current) return;
      const id = activeIdRef.current;
      const moveNotes = appSettingsRef.current.moveNotesWithTiming;
      markStructural();
      setDifficulties((previous) =>
        previous.map((difficulty) => {
          if (difficulty.id !== id) return difficulty;
          const mapTime = (time: number) => Math.max(0, time + deltaMs);
          const bookmarks = difficulty.bookmarks?.map(mapTime);
          const timingPoints = difficulty.timingPoints.map((point) => ({
            ...point,
            time: point.time + deltaMs,
          }));
          return {
            ...difficulty,
            timingPoints,
            notes: moveNotes
              ? notesFollowingTiming(difficulty.notes, difficulty.timingPoints, timingPoints)
              : difficulty.notes,
            previewTime:
              difficulty.previewTime >= 0
                ? mapTime(difficulty.previewTime)
                : difficulty.previewTime,
            bookmarks,
            bookmarkLabels: remapBookmarkLabels(
              difficulty.bookmarks,
              difficulty.bookmarkLabels,
              mapTime,
            ),
          };
        }),
      );
    },
    [markStructural, appSettingsRef, canEditRef],
  );

  const runAutoTime = useCallback(() => {
    const buffer = waveform?.buffer;
    if (!buffer) return;
    setAutoTimeStatus("detecting");
    const points = activeTimingPoints;
    const rate = activeRate;
    // Let the "Listening..." state paint before detection blocks the thread.
    window.setTimeout(() => {
      const raw = detectBpmFromBuffer(buffer);
      if (!raw) {
        setAutoTimeStatus("failed");
        return;
      }
      // Detection runs in audio-file time; a rate-changed difficulty hears
      // the song rate× faster, so its BPM scales up and offsets shrink.
      const bpm = Math.round(raw.bpm * rate * 1000) / 1000;
      const offsetMs = Math.round(raw.offsetMs / rate);
      const reds = sortedPoints(points).filter((p) => p.uninherited);
      const target =
        [...reds].reverse().find((p) => p.time <= offsetMs) ?? reds[0];
      applyTimingPoints(
        target
          ? points.map((p) =>
              p.id === target.id ? { ...p, bpm, time: offsetMs } : p,
            )
          : [...points, makeRedPoint(offsetMs, bpm)],
      );
      setAutoTimeResult({ bpm, offsetMs, confidence: raw.confidence });
      setAutoTimeStatus("done");
    }, 30);
  }, [waveform, activeRate, activeTimingPoints, applyTimingPoints]);

  const setPreviewPoint = useCallback(
    (ms: number) => {
      patchDifficulty(activeIdRef.current, { previewTime: Math.round(ms) });
    },
    [patchDifficulty],
  );

  // Phones keep the menu quiet: no song starts under a one-screen menu.
  const menuMusicEnabled =
    appSettings.menuMusicEnabled && !phoneViewport && !hasProject && !packCreatorOpen && !sharedSlug;
  // The song waits out the intro and starts with its flash, as the menu shows.
  const menuMusic = useMenuMusic(
    menuMusicEnabled,
    osuLive.running || introCovering,
    audio.volume * outputVolume,
  );
  const toggleMenuMusic = menuMusic.toggle;
  const nextMenuTrack = menuMusic.next;
  const previousMenuTrack = menuMusic.previous;
  const setMenuMusicDucking = menuMusic.setAmbientDucking;
  const fadeOutMenuMusic = menuMusic.fadeOut;

  const [exitOutro, setExitOutro] = useState<{
    from: DOMRect | null;
    reduced: boolean;
  } | null>(null);
  const exiting = exitOutro !== null;
  const exitingRef = useRef(false);
  const handleExitApp = useCallback(() => {
    if (exitingRef.current) return;
    exitingRef.current = true;
    const reduced = reduceMotion();
    const ms = exitAnimationMs(reduced);
    // The outro's logo starts from the menu's, when the menu is showing.
    const box = document.querySelector("[data-exit-logo]")?.getBoundingClientRect();
    setExitOutro({ from: box && box.width > 0 ? box : null, reduced });
    fadeOutMenuMusic(
      ms,
      reduced ? undefined : { to: OUTRO.musicDipTo, ms: OUTRO.musicDipMs },
    );
    pauseAudio();
    window.setTimeout(() => {
      exitDesktopApp().catch(() => {
        exitingRef.current = false;
        setExitOutro(null);
      });
    }, ms);
  }, [fadeOutMenuMusic, pauseAudio]);
  // The window's close button and Alt+F4 quit the same way.
  useEffect(() => onQuitRequested(handleExitApp), [handleExitApp]);
  // The menu's presence channel is open to every signed-in user, so it only
  // carries what the user shows to everyone.
  const { privacy: myPrivacy, loaded: myPrivacyLoaded } = useMyPrivacy(
    authUser,
    featureFlags.social,
  );
  const onlinePlayers = useOnlinePresence(
    () => {
      if (myPrivacy && myPrivacy.activity !== "everyone") return null;
      const title = meta.title.trim();
      return hasProject ? title || null : null;
    },
    appSettings.hideStatus ||
      !myPrivacyLoaded ||
      (myPrivacy !== null && myPrivacy.online_status !== "everyone"),
  );

  const [aiModReport, setAiModReport] = useState<AiModReport | null>(null);
  const [aiModFiles, setAiModFiles] = useState<AiModFileFacts | undefined>();
  const [confirmResnap, setConfirmResnap] = useState(false);

  // The report engine and the ranked-map corpus it compares against load with
  // the AiMod dialog, not with the app.
  const runAiModCheck = useCallback(() => {
    const input = {
      meta: metaRef.current,
      difficulties: difficultiesRef.current,
      audioFiles,
      bgFiles,
      audioDurationMs: sourceDurationRef.current
        ? Math.round(sourceDurationRef.current)
        : undefined,
      files: aiModFiles,
      sampleFiles: sampleFilesRef.current,
    };
    void import("./lib/aimod").then(({ runAiMod }) => setAiModReport(runAiMod(input)));
  }, [audioFiles, bgFiles, aiModFiles]);

  // The file checks need the audio and backgrounds read; the report fills them
  // in once reading finishes.
  useEffect(() => {
    if (modal !== "aimod") return;
    let cancelled = false;
    import("./lib/aimodFiles")
      .then(({ collectAiModFileFacts }) =>
        collectAiModFileFacts(inUse.audio, inUse.bg, sampleFiles),
      )
      .then((facts) => {
        if (!cancelled) setAiModFiles(facts);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [modal, inUse.audio, inUse.bg, sampleFiles]);

  // Fresh file facts re-run the check, and so does a swapped file: until its
  // facts are read the check skips it, so a resolved issue leaves at once.
  useEffect(() => {
    if (modal === "aimod") runAiModCheck();
    // Only those should re-run the check here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aiModFiles, audioFiles, bgFiles]);

  // AiMod also runs in the background so the header can flag errors without
  // the dialog open. It waits for a pause in editing, then for an idle moment,
  // and never runs during playback or a playtest, where it would cost frames.
  useEffect(() => {
    if (!hasProject || modal === "aimod" || audio.isPlaying || playtest.active) return;
    let cancelled = false;
    let idleId: number | null = null;
    const idleWindow = window as typeof window & {
      requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    const check = () => {
      void Promise.all([import("./lib/aimodFiles"), import("./lib/aimod")])
        .then(async ([{ collectAiModFileFacts }, { runAiMod }]) => {
          const files = await collectAiModFileFacts(
            inUseRef.current.audio,
            inUseRef.current.bg,
            sampleFilesRef.current,
          );
          if (cancelled) return;
          setAiModFiles(files);
          setAiModReport(
            runAiMod({
              meta: metaRef.current,
              difficulties: difficultiesRef.current,
              audioFiles: audioFilesRef.current,
              bgFiles: bgFilesRef.current,
              audioDurationMs: sourceDurationRef.current
                ? Math.round(sourceDurationRef.current)
                : undefined,
              files,
              sampleFiles: sampleFilesRef.current,
            }),
          );
        })
        .catch(() => {});
    };
    const timer = window.setTimeout(() => {
      if (idleWindow.requestIdleCallback) idleId = idleWindow.requestIdleCallback(check, { timeout: 2000 });
      else check();
    }, AIMOD_BACKGROUND_DELAY_MS);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      if (idleId !== null) idleWindow.cancelIdleCallback?.(idleId);
    };
  }, [hasProject, modal, audio.isPlaying, playtest.active, meta, difficulties, audioFiles, bgFiles, sampleFiles]);

  // Another project's report must not flag this one.
  useEffect(() => {
    setAiModReport(null);
  }, [localProjectId]);
  const aiModErrors = hasProject ? (aiModReport?.errors ?? 0) : 0;

  const { fixProgress, resolvedFixes, resolveAiModFix, undoAiModFix } = useAiModFixes({
    audioFiles,
    bgFiles,
    audioFilesRef,
    bgFilesRef,
    setAudioFiles,
    setBgFiles,
    setDifficulties,
    markStructural,
    announceAssetChange,
    canEditRef,
  });

  const openAiMod = useCallback(() => {
    runAiModCheck();
    setModal("aimod");
  }, [runAiModCheck]);

  // Only AiMod and its Resnap prompt show this, so it is not worked out on
  // every edit while neither is open.
  const aiModUnsnappedNeeded = modal === "aimod" || confirmResnap;
  const aiModUnsnapped = useMemo(() => {
    if (!aiModUnsnappedNeeded) return 0;
    const d = difficulties.find((x) => x.id === activeId);
    if (!d) return 0;
    const pts = d.timingPoints?.length ? d.timingPoints : [];
    return countUnsnapped(d.notes, pts);
  }, [aiModUnsnappedNeeded, difficulties, activeId]);

  const handleAiModJump = useCallback(
    (issue: AiModIssue, time?: number) => {
      if (issue.diffId && issue.diffId !== activeIdRef.current)
        setActiveId(issue.diffId);
      const target = time ?? issue.time;
      if (target !== undefined) seekAudio(Math.max(0, target));
    },
    [seekAudio],
  );

  const handleResnap = useCallback(() => {
    setConfirmResnap(false);
    const id = activeIdRef.current;
    const d = difficultiesRef.current.find((x) => x.id === id);
    if (!d) return;
    const pts = d.timingPoints?.length ? d.timingPoints : [];
    const { notes, moved } = resnapNotes(d.notes, pts);
    if (moved > 0) {
      patchDifficulty(id, { notes });
      // Re-run against the updated notes so the panel reflects the fix.
      const input = {
        meta: metaRef.current,
        difficulties: difficultiesRef.current.map((x) =>
          x.id === id ? { ...x, notes } : x,
        ),
        audioFiles,
        bgFiles,
        audioDurationMs: sourceDurationRef.current
          ? Math.round(sourceDurationRef.current)
          : undefined,
        files: aiModFiles,
        sampleFiles: sampleFilesRef.current,
      };
      void import("./lib/aimod").then(({ runAiMod }) => setAiModReport(runAiMod(input)));
    }
  }, [patchDifficulty, audioFiles, bgFiles, aiModFiles]);
  const setWaveformSensitivity = useCallback((value: number) => {
    setAppSettings((settings) => ({
      ...settings,
      waveformSensitivity: value,
    }));
  }, [setAppSettings]);
  // A timestamp in a discussion jumps there and selects the notes it names.
  const goToCommentTimestamp = useCallback(
    (stamp: OsuTimestamp, difficultyId: string | null) => {
      if (difficultyId && difficultyId !== active.id) {
        if (!difficulties.some((difficulty) => difficulty.id === difficultyId)) return;
        // Hand selection to the destination editor once its notes are mounted.
        setActiveId(difficultyId);
        setCommentTimestamp({ difficultyId, stamp });
      } else {
        const editor = phoneEditorRef.current;
        if (editor) editor.goToTimestamp(stamp);
        else seekAudio(stamp.time, "smooth");
      }
      // On a phone the panel covers the editor, so it steps aside.
      if (phoneViewport) setCommentsOpen(false);
    },
    [active.id, difficulties, seekAudio, phoneViewport],
  );
  const openTimelineComment = useCallback(
    (time: number, id?: string) => {
      seekAudio(time, "smooth");
      setCommentsOpen(true);
      if (id) setCommentFocus({ id, nonce: Date.now() });
    },
    [seekAudio],
  );
  const openDifficultyComments = useCallback((id: string) => {
    setActiveId(id);
    setPhonePanel(null);
    setCommentFocus({ nonce: Date.now() });
    setCommentsOpen(true);
  }, []);
  const openEditorComment = useCallback((comment: EditorComment) => {
    openTimelineComment(comment.time_ms, comment.id);
  }, [openTimelineComment]);
  const acknowledgeCommentTimestamp = useCallback(() => setCommentTimestamp(null), []);
  const queueDifficultyDelete = useCallback(
    (ids: string[]) => setPendingDeleteDiffIds(ids),
    [],
  );
  const renameDifficulty = useCallback(
    (id: string, name: string) => patchDifficulty(id, { name }),
    [patchDifficulty],
  );
  const {
    addBookmark,
    clearBookmarkLoop,
    removeBookmark,
    renameBookmark,
    seekBookmark,
    seekNextBookmark,
    seekPreviousBookmark,
    setBookmarkLoopEnd,
    setBookmarkLoopStart,
    setFadeIn,
    setFadeOut,
    resetTrimAndFades,
    setTrimEnd,
    setTrimStart,
    toggleBookmarkLoop,
  } = useTimelineEdits({
    activeIdRef,
    canEditRef,
    commitDiffFields,
    currentTimeRef,
    difficultiesRef,
    durationRef,
    markStructural,
    seekAudio,
    setBookmarkLoop,
    setDifficulties,
  });
  const {
    addDifficulty,
    copyDifficulty,
    createRateDifficulty,
    deleteDifficulties,
    duplicateDifficulty,
    pasteDifficulty,
  } = useDifficultyActions({
    activeId,
    activeIdRef,
    announceAssetChange,
    audioFilesRef,
    authUserRef,
    backupRecovery,
    bgFilesRef,
    canEditRef,
    difficulties,
    difficultiesRef,
    markStructural,
    metaRef,
    setActiveId,
    setAudioFiles,
    setBgFiles,
    setDifficulties,
    setImportNotice,
    setMeta,
    setVideoFiles,
    t,
    timingPoints,
    videoFilesRef,
  });
  const {
    addNotes,
    applyCopyHitsounds,
    applyCopyHitsoundsToAll,
    applyCropToBrackets,
    applyDropShortLns,
    applyFullLong,
    applyFullRice,
    applySelectionLong,
    applySelectionRice,
    applyShiftLnEnds,
    deleteNote,
    deleteNotes,
    hitsoundSources,
    hitsoundTargets,
    moveNotes,
    placeNote,
  } = useNoteEditing({
    active,
    activeId,
    activeIdRef,
    announceShortcut,
    commitNoteOp,
    difficulties,
    difficultiesRef,
    selectionRange,
    t,
    timingPointsRef,
    view,
  });
  const applyingHistoryHolder = useRef<{ current: boolean } | null>(null);
  // Declared before useEditHistory so its effect reads the collaborator and
  // undo flags before that hook's effect clears them.
  useMappingActivity({
    authUser,
    enabled: featureFlags.social,
    hasProject,
    cloudProjectId,
    localProjectId,
    meta,
    activeDifficulty: hasProject ? active : null,
    difficulties,
    timingPoints,
    modal,
    socialOpen: socialRoute !== null,
    playtesting: playtest.active,
    playing: audio.isPlaying,
    isRemoteChange: () =>
      applyingRemoteRef.current || (applyingHistoryHolder.current?.current ?? false),
  });
  const {
    applyingHistoryRef,
    canRedo,
    canUndo,
    historyCurrent,
    historyEntries,
    jumpHistory,
    redo,
    redoStackRef,
    undo,
    undoStackRef,
  } = useEditHistory({
    applyingRemoteRef,
    canEditRef,
    collabRef,
    difficulties,
    historyPanel,
    liveEnabled,
    markStructural,
    meta,
    modal,
    noteRecoveryEdit,
    onKeptChanges: (count) => setImportNotice(t("history.keptCollaboratorChanges", { count })),
    opRedoRef,
    opUndoRef,
    sessionActiveRef,
    setActiveId,
    setDifficulties,
    setMeta,
    setTimingPoints,
    t,
    timingPoints,
  });
  applyingHistoryHolder.current = applyingHistoryRef;
  const {
    addOsuDifficulties,
    importArchive,
    importFromOsu,
    importMapFile,
    importOsuProjectFile,
    importPackSong,
    importQuaFile,
    importSmFile,
    loadSampleMap,
    logProjectCreated,
    onImportSmPack,
    openOsuAsProject,
    openOsuFiles,
    packError,
    replaceProject,
    requestImportQua,
    requestImportSm,
    scannedPackSongs,
    scanningPack,
    setPackError,
    setScannedPackSongs,
  } = useProjectLoading({
    activeIdRef,
    announceAssetChange,
    applyingHistoryRef,
    audioFilesRef,
    authUserRef,
    bgFilesRef,
    canEditRef,
    difficultiesRef,
    hasProjectContent,
    importStartedRef,
    markStructural,
    metaRef,
    projectStartedRef,
    redoStackRef,
    setActiveId,
    setAppSettings,
    setAudioFiles,
    setBgFiles,
    setCloudOwnerId,
    setCloudProjectId,
    setDifficulties,
    setImportError,
    setImportNotice,
    setImportProgress,
    setImportingMap,
    setLocalProjectId,
    setMeta,
    setModal,
    setMyRole,
    setNeedsSongHint,
    setPendingImport,
    setPendingOsuDiffs,
    setProjectStarted,
    setPublicMap,
    setReferenceId,
    setSampleFiles,
    setTimingPoints,
    setVideoFiles,
    setZenMode,
    t,
    undoStackRef,
    videoFilesRef,
  });

  // "Playtest it" on a map's public page: the difficulty to play once the map
  // it opens is in, by name, since importing gives difficulties new ids.
  const [sharedPlaytest, setSharedPlaytest] = useState<string | null>(null);
  const openSharedMap = useCallback(
    (file: File, playtestDifficulty?: string) => {
      setSharedSlug(null);
      if (typeof history !== "undefined") {
        history.replaceState(null, "", "/");
      }
      setSharedPlaytest(playtestDifficulty ?? null);
      void importMapFile(file);
    },
    [importMapFile],
  );
  useEffect(() => {
    if (sharedPlaytest === null || importingMap) return;
    // The import failed: there is nothing to play.
    if (!hasProject) {
      setSharedPlaytest(null);
      return;
    }
    const target = difficulties.find((d) => d.name === sharedPlaytest) ?? null;
    if (target && target.id !== active.id) {
      setActiveId(target.id);
      return;
    }
    if (!audioFile || !(audio.duration > 0)) return;
    setSharedPlaytest(null);
    startPlaytest(0);
  }, [sharedPlaytest, importingMap, hasProject, difficulties, active.id, audioFile, audio.duration, startPlaytest]);

  /** Opens a saved project, from this browser's projects or the recovery store. */
  const applySavedProject = useCallback(
    (saved: SavedProject, localProjectId: string) => {
      const loaded = (files: { name: string; blob: Blob }[] = []) =>
        Object.fromEntries(
          files.map((f) => [f.name, { name: f.name, url: URL.createObjectURL(f.blob), blob: f.blob }]),
        );
      // Saves from before multi-file support hold one song and one picture,
      // which every difficulty without its own takes.
      const legacyAudio = !saved.audioFiles?.length && saved.audio ? saved.audio : null;
      const legacyBg =
        !saved.backgroundFiles?.length && saved.background ? saved.background : null;
      replaceProject({
        meta: saved.meta,
        timingPoints: saved.timingPoints,
        difficulties: saved.difficulties.map((d) => ({
          ...d,
          ...(legacyAudio && !d.audioFilename ? { audioFilename: legacyAudio.name } : {}),
          ...(legacyBg && !d.backgroundFilename ? { backgroundFilename: legacyBg.name } : {}),
        })),
        activeId: saved.activeId,
        audioFiles: loaded(legacyAudio ? [legacyAudio] : saved.audioFiles),
        backgroundFiles: loaded(legacyBg ? [legacyBg] : saved.backgroundFiles),
        videoFiles: loaded(saved.videoFiles),
        sampleFiles: Object.fromEntries(
          (saved.sampleFiles ?? []).map((sample) => [sample.name, sample]),
        ),
        localProjectId,
      });
      const isLegacyView = "zoom" in saved.view;
      setView(loadViewPreferences() ?? {
        ...DEFAULT_VIEW,
        snapDivisor: saved.view.snapDivisor,
        scrollSpeed: isLegacyView
          ? DEFAULT_VIEW.scrollSpeed
          : Math.round(
              Math.min(
                MAX_SCROLL_SPEED,
                Math.max(MIN_SCROLL_SPEED, saved.view.scrollSpeed),
              ),
            ),
      });
      setBgScope(saved.bgScope);
    },
    [replaceProject],
  );

  const loadLocalProject = useCallback(
    async (id: string) => {
      setModal(null);
      setImportingMap(true);
      try {
        const saved = await loadProject(id).catch(() => null);
        if (!saved) return;
        const localId = saved.localId ?? id;
        applySavedProject(saved, localId);
        keptCloudLinkRef.current = saved.cloud ? { localId, link: saved.cloud } : null;
      } finally {
        setImportingMap(false);
      }
    },
    [applySavedProject],
  );
  const musicVolume = audio.volume;
  const {
    accountSyncError,
    accountSyncStatus,
  } = useAccountSettingsSync({
    appSettings,
    authUser,
    authUserRef,
    hitsoundSkinSource,
    locale,
    musicVolume,
    setAppSettings,
    setAudioVolume,
    setHitsoundSkinSource,
    setLocale,
    setView,
    view,
  });

  // Runs under the session intro, which waits for it before lifting.
  const [chunksReady, setChunksReady] = useState(false);
  useEffect(() => {
    let cancelled = false;
    preloadUiSounds();
    void preloadLazyChunks().then(() => {
      if (cancelled) return;
      setChunksReady(true);
      // Desktop: the window comes out from behind the splash now, with
      // everything the first screens need already loaded.
      signalAppReady();
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (exportCheck || pendingImport || showHomeConfirm || exitConfirm)
      playUiSound("areYouSure");
  }, [exportCheck, pendingImport, showHomeConfirm, exitConfirm]);

  // Esc in the editor, once nothing else wants it: open windows and menus
  // close themselves, the playfield steps back through a drag, the selection
  // and the placement tool, side panels fold away, and only then does it ask
  // to go back to the menu. A playtest keeps Esc for pausing.
  const escStateRef = useRef({
    hasProject: false,
    playtestActive: false,
    commentsOpen: false,
    layoutEditing: false,
    panelsArranging: false,
    blocked: false,
  });
  escStateRef.current = {
    hasProject: projectStarted,
    playtestActive: playtest.active,
    commentsOpen,
    layoutEditing,
    panelsArranging,
    blocked:
      modal !== null ||
      packCreatorOpen ||
      phoneMenuOpen ||
      askBgScope ||
      mapperPrompt !== null ||
      pendingImport !== null ||
      exportCheck !== null ||
      showHomeConfirm ||
      exitConfirm ||
      pendingDeleteDiffIds !== null,
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
      if (isTypingTarget(e.target)) return;
      // What was open is judged as the key goes down, before anything closes:
      // Esc that shuts a window, menu or dialog does nothing more.
      const s = escStateRef.current;
      if (!s.hasProject || s.playtestActive || s.blocked) return;
      if (document.querySelector('[role="dialog"], [role="menu"], [role="listbox"], [aria-modal="true"]')) return;
      const step = s.commentsOpen
        ? () => setCommentsOpen(false)
        : s.layoutEditing
          ? () => setLayoutEditing(false)
          : s.panelsArranging
            ? () => setPanelsArranging(false)
            : () => setShowHomeConfirm(true);
      // Acted on after every other listener has had the key, whichever order
      // they were added in, so the playfield's own steps (a drag, the
      // selection, the placement tool) come first.
      window.setTimeout(() => {
        if (!e.defaultPrevented) step();
      }, 0);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    const id = window.setTimeout(() => saveViewPreferences(view), 200);
    return () => window.clearTimeout(id);
  }, [view]);

  useEffect(() => {
    const v = loadVolume();
    if (v !== null) setAudioVolume(v);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    const id = window.setTimeout(() => saveVolume(audio.volume), 200);
    return () => window.clearTimeout(id);
  }, [audio.volume]);

  const hasAudioRef = useRef(false);
  hasAudioRef.current = !!audioFile;
  const isPlayingRef = useRef(false);
  isPlayingRef.current = audio.isPlaying;

  // The skin dialog previews against the running song, so opening it starts
  // playback and closing it hands the transport back the way it was found.
  // Space still toggles while it is open (see shouldIgnoreHotkey). Only the
  // dialog's own stage moves: the editor behind it is frozen for as long as
  // the dialog is up, so nothing scrolls past under the dialog.
  const resumeAfterSkinRef = useRef(false);
  useEffect(() => {
    if (modal !== "skin" || !hasAudioRef.current) return;
    resumeAfterSkinRef.current = isPlayingRef.current;
    if (!isPlayingRef.current) playAudio();
    return () => {
      if (!resumeAfterSkinRef.current) pauseAudio();
    };
    // Deliberately keyed on the dialog alone: audio.isPlaying changes as the
    // song is toggled, and re-running then would fight the user.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modal]);
  const skinPreviewOpen = modal === "skin";
  const editorCanvasPlaying = audio.isPlaying && !skinPreviewOpen;


  const resetFileDrag = useCallback(() => {
    dragDepthRef.current = 0;
    setIsDragging(false);
  }, []);

  const onDragEnter = useCallback((e: React.DragEvent) => {
    if (!hasDraggedFiles(e.dataTransfer)) return;
    e.preventDefault();
    dragDepthRef.current += 1;
    setIsDragging(true);
  }, []);

  const onDragOver = useCallback((e: React.DragEvent) => {
    if (!hasDraggedFiles(e.dataTransfer)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
    if (dragDepthRef.current === 0) dragDepthRef.current = 1;
    setIsDragging(true);
  }, []);

  const onDragLeave = useCallback((e: React.DragEvent) => {
    if (!hasDraggedFiles(e.dataTransfer) && dragDepthRef.current === 0) return;
    e.preventDefault();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) setIsDragging(false);
  }, []);

  useEffect(() => {
    const onDocumentDragLeave = (e: DragEvent) => {
      if (!hasDraggedFiles(e.dataTransfer) && dragDepthRef.current === 0)
        return;
      if (e.relatedTarget === null) resetFileDrag();
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") resetFileDrag();
    };

    document.addEventListener("dragleave", onDocumentDragLeave);
    document.addEventListener("dragend", resetFileDrag);
    document.addEventListener("drop", resetFileDrag);
    window.addEventListener("blur", resetFileDrag);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      document.removeEventListener("dragleave", onDocumentDragLeave);
      document.removeEventListener("dragend", resetFileDrag);
      document.removeEventListener("drop", resetFileDrag);
      window.removeEventListener("blur", resetFileDrag);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [resetFileDrag]);

  const openFiles = useCallback(
    (files: File[]) => {
      const osk = files.find(isOskFile);
      if (osk) {
        void onSkinFile(osk, "visual");
        return;
      }
      const osz = files.find(isOszFile);
      if (osz) {
        void importArchive(osz);
        return;
      }
      const osus = files.filter(isOsuFile);
      if (osus.length) {
        void openOsuFiles(osus);
        return;
      }
      const sm = files.find(isSmFile);
      if (sm) {
        requestImportSm(sm);
        return;
      }
      const qua = files.find(isSingleChartFile);
      if (qua) {
        requestImportQua(qua);
        return;
      }
      const audioF = files.find(isAudioFile);
      if (audioF) {
        onAudioFile(audioF);
        setAutoTimeOpen(true);
        setAutoTimeStatus("idle");
        setAutoTimeResult(null);
      }
      const image = files.find(isImageFile);
      if (image) onBackgroundFile(image);
      const videoF = files.find(isVideoFile);
      if (videoF) onVideoFile(videoF);
    },
    [onAudioFile, onBackgroundFile, onVideoFile, onSkinFile, importArchive, openOsuFiles, requestImportSm, requestImportQua],
  );

  useEffect(() => setLaunchFileConsumer(openFiles), [openFiles]);

  useEffect(() => {
    if (!isDesktopApp()) return;
    let stop: (() => void) | null = null;
    let live = true;
    void watchLaunchFiles(openFiles).then((unlisten) => {
      if (live) stop = unlisten;
      else unlisten();
    });
    return () => {
      live = false;
      stop?.();
    };
  }, [openFiles]);

  const onDrop = useCallback(
    async (e: React.DragEvent) => {
      e.preventDefault();
      resetFileDrag();

      if (e.dataTransfer.items?.length) {
        const entries = Array.from(e.dataTransfer.items)
          .map((item) => item.webkitGetAsEntry())
          .filter((entry): entry is FileSystemEntry => !!entry);
        if (entries.some((entry) => entry.isDirectory)) {
          setImportingMap(true);
          try {
            const { scanPackFromDrop } = await import("./lib/smPackImport");
            const songs = await scanPackFromDrop(entries);
            if (songs.length === 1) {
              importPackSong(songs[0]);
              setImportingMap(false);
              return;
            }
            if (songs.length > 1) {
              setScannedPackSongs(songs);
              setImportingMap(false);
              setModal("packBrowser");
              return;
            }
          } catch {
            setImportError(t("app.droppedFolderFailed"));
            setImportingMap(false);
            return;
          }
          setImportingMap(false);
        }
      }

      openFiles(Array.from(e.dataTransfer.files));
    },
    [openFiles, importPackSong, resetFileDrag, t, setScannedPackSongs, setImportError],
  );

  const canExport = Object.keys(audioFiles).length > 0 && totalNotes > 0;
  const hasMalodyDifficulty = difficulties.some(
    (difficulty) => difficulty.keyCount <= MALODY_MAX_KEYS,
  );
  const hasQuaverDifficulty = difficulties.some((difficulty) =>
    isQuaverKeyCount(difficulty.keyCount),
  );

  useEffect(() => {
    setAudioAmbientDucking(modalAtmosphereActive);
  }, [setAudioAmbientDucking, modalAtmosphereActive]);

  useEffect(() => {
    setMenuMusicDucking(modalAtmosphereOpen);
  }, [setMenuMusicDucking, modalAtmosphereOpen]);

  useEffect(() => {
    if (!menuMusicEnabled) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
      if (isTypingTarget(e.target)) return;
      const letter = e.key.length === 1 ? e.key.toLowerCase() : "";
      const arrow =
        (e.key === "ArrowLeft" || e.key === "ArrowRight") && !dialogIsOpen()
          ? e.key
          : "";
      const action =
        letter === "c"
          ? toggleMenuMusic
          : letter === "v" || arrow === "ArrowLeft"
            ? nextMenuTrack
            : letter === "x" || arrow === "ArrowRight"
              ? previousMenuTrack
              : null;
      if (!action) return;
      e.preventDefault();
      action();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [menuMusicEnabled, toggleMenuMusic, nextMenuTrack, previousMenuTrack]);

  const openMapCard = useCallback((start: MapCardPresetOption | null = null) => {
    setMapCardStart(start);
    setModal("mapCard");
  }, []);

  const [feedbackTaskKey, setFeedbackTaskKey] = useState(0);
  const offerMapCard = useCallback((target: string) => {
    // Every export that went through ends here.
    recordFeedbackExport();
    setFeedbackTaskKey((key) => key + 1);
    if (appSettingsRef.current.offerMapCardAfterExport) {
      setMapCardOffer({ target, open: true });
    }
  }, [appSettingsRef]);
  const {
    confirmMapperName,
    doExportOsz,
    exportIssues,
    exportProgress,
    exporting,
    handleExportBackground,
    handleExportMcz,
    handleExportOsu,
    handleExportOsz,
    handleExportQp,
    handleExportSm,
    handleLoadFromOsu,
    handleSendToOsu,
    handleSyncToOsu,
    osuBusy,
    removeDuplicates,
    setExportIssues,
  } = useMapExport({
    active,
    activeBackground: activeBg,
    activeTimingPoints,
    appSettings,
    audioFile,
    audioFiles,
    authUser,
    authUserRef,
    bgFiles,
    canEditRef,
    difficulties,
    exportCheck,
    hasProjectContent,
    importMapFile,
    mapperPrompt,
    markStructural,
    meta,
    offerMapCard,
    sampleFiles,
    setDifficulties,
    setExportCheck,
    setImportError,
    setImportNotice,
    setMapperPrompt,
    setMeta,
    setOsuApp,
    setPendingImport,
    t,
    timingPoints,
    videoFiles,
  });

  // Offered wherever the user is about to choose a map from somewhere else, so
  // the one already open in song select is one click away.
  const osuSelected = osuLive.connected ? osuLive.map : null;
  const osuOpenProps = osuSelected
    ? {
        map: osuSelected,
        busy: osuBusy || importingMap,
        onOpen: () => {
          // Harmless on the start screen, where no dialog is open.
          setModal(null);
          void handleLoadFromOsu();
        },
      }
    : null;
  const osuPrompt = osuOpenProps ? <OsuOpenPrompt {...osuOpenProps} /> : null;
  const osuBanner = osuOpenProps ? (
    <OsuOpenPrompt {...osuOpenProps} variant="slab" />
  ) : null;

  const importFile = useCallback(
    (file: File) => {
      if (/\.(sm|ssc)$/i.test(file.name)) {
        void importSmFile(file);
      } else if (/\.(qua|mc)$/i.test(file.name)) {
        void importQuaFile(file);
      } else if (/\.osu$/i.test(file.name)) {
        void importOsuProjectFile(file);
      } else {
        void importMapFile(file);
      }
    },
    [importSmFile, importQuaFile, importOsuProjectFile, importMapFile],
  );

  const confirmImportWithoutExport = useCallback(() => {
    if (!pendingImport) return;
    const file = pendingImport;
    setPendingImport(null);
    importFile(file);
  }, [pendingImport, importFile]);

  const confirmExportAndImport = useCallback(async () => {
    if (!pendingImport) return;
    const file = pendingImport;
    setPendingImport(null);
    try {
      await doExportOsz();
      importFile(file);
    } catch {
      setImportError(t("app.exportBeforeImportFailed"));
    }
  }, [pendingImport, doExportOsz, importFile, t, setImportError]);

  const cancelPendingImport = useCallback(() => {
    setPendingImport(null);
  }, []);

  const openPendingOsuAsMap = useCallback(() => {
    const entry = pendingOsuDiffs?.[0];
    if (!entry) return;
    setPendingOsuDiffs(null);
    if (hasProjectContent) setPendingImport(entry.file);
    else void openOsuAsProject([entry]);
  }, [pendingOsuDiffs, hasProjectContent, openOsuAsProject]);

  const projectVaultKey = projectStorageKey(localProjectId);
  const {
    acceptRecoveryOffer,
    dismissRecoveryOffer,
    handleRestoreSnapshot,
    recoveryBusy,
    recoveryOffer,
    restoreBackup,
    restoreUnsavedWork,
  } = useRecoveryActions({
    appSettingsRef,
    applySavedProject,
    backupRecovery,
    canEditRef,
    localProjectIdRef,
    markRecoverySaved,
    markStructural,
    noteRecoveryEdit,
    projectStartedRef,
    projectVaultKey,
    recoverySaveToken,
    setActiveId,
    setBgScope,
    setDifficulties,
    setImportError,
    setImportNotice,
    setMeta,
    setModal,
    setTimingPoints,
    t,
    viewRef,
  });
  // A cloud map's copy here remembers the cloud save it is in step with, so
  // it can open offline and its edits can be merged back later.
  const cloudCopyLink = useCallback((): CloudCopyLink | undefined => {
    const projectId = cloudProjectIdRef.current;
    if (projectId) {
      return {
        projectId,
        owner: cloudOwnerIdRef.current,
        role: myRoleRef.current,
        revision: cloudSync.revision,
        base: cloudSync.baseChart,
      };
    }
    const kept = keptCloudLinkRef.current;
    return kept && kept.localId === localProjectIdRef.current ? kept.link : undefined;
  }, [cloudProjectIdRef, cloudSync, localProjectIdRef]);
  const {
    handleSave,
    saveErrorDetail,
    saveStatus,
    setSaveStatus,
  } = useLocalSave({
    activeId,
    appSettings,
    cloudLink: cloudCopyLink,
    audioFiles: inUse.audio,
    bgFiles: inUse.bg,
    bgScope,
    canEdit,
    difficulties,
    localProjectId,
    markRecoverySaved,
    meta,
    projectStarted,
    recoverySaveToken,
    sampleFiles,
    skin,
    timingPoints,
    videoFiles: inUse.video,
    view,
  });
  const {
    cloudSaveStatus,
    duplicateCloudMatches,
    handleCloudSave,
    loadCloudProject,
    setCloudSaveStatus,
    setDuplicateCloudMatches,
  } = useCloudProject({
    activeId,
    announceCloudSave,
    applySavedProject,
    assetAttemptsRef,
    audioFiles: inUse.audio,
    authUser,
    authUserRef,
    bgFiles: inUse.bg,
    bgScope,
    cloudProjectId,
    cloudSync,
    difficulties,
    flushPendingCloudSave,
    localEditVersionRef,
    localProjectId,
    markRecoverySaved,
    meta,
    opRedoRef,
    opUndoRef,
    pendingDocSyncRef,
    pendingSeekRef,
    publishedAssetBlobsRef,
    recoverySaveToken,
    refreshAuth,
    replaceProject,
    sampleFiles,
    setBgScope,
    setCloudError,
    setCloudOwnerId,
    setCloudProjectId,
    setImportingMap,
    setLocalProjectId,
    setModal,
    setMyRole,
    setView,
    timingPoints,
    view,
  });
  useEffect(() => {
    if (saveStatus === "saved" || cloudSaveStatus === "saved") setFeedbackTaskKey((key) => key + 1);
  }, [saveStatus, cloudSaveStatus]);

  /** Opens a cloud map, from this device's copy when the cloud can't be reached. */
  const openCloudMap = useCallback(
    async (id: string): Promise<CloudOpenResult> => {
      const result = await loadCloudProject(id);
      if (result === "offline") setImportNotice(t("cloud.openedOffline"));
      else if (result === "resumed") setImportNotice(t("cloud.resumedCopy"));
      return result;
    },
    [loadCloudProject, t],
  );

  /**
   * Opens a start-menu local entry. A cloud map's copy, or a local map saved
   * to the cloud from here, opens as the cloud map when signed in; when that
   * fails it opens as the local map it is.
   */
  const openLocalEntry = useCallback(
    async (id: string) => {
      const cloudId = authUser ? cloudMapOf(id) : null;
      if (!cloudId) {
        await loadLocalProject(id);
        return;
      }
      const result = await openCloudMap(cloudId);
      if (result === "failed" || result === "unreachable") {
        setCloudError(null);
        await loadLocalProject(id);
      }
    },
    [authUser, loadLocalProject, openCloudMap, setCloudError],
  );

  const {
    dismissInboxNotification,
    ignoreInvite,
    invites,
    joinInvite,
    markInboxAllRead,
    markInboxNotificationRead,
    markInboxNotificationUnread,
    notifications,
    notificationsError,
    notificationsLoading,
    openInboxNotification,
    refreshNotifications,
  } = useNotificationInbox({
    authUser,
    authUserRef,
    cloudProjectIdRef,
    loadCloudProject,
    openInternal: openSocialPath,
  });
  const {
    counts: socialCounts,
    refreshCounts: refreshSocialCounts,
    refreshKey: socialRefreshKey,
  } = useSocialPresence({
    authUser,
    enabled: featureFlags.social,
    notifications,
    hideStatus: appSettings.hideStatus,
    activity: hasProject ? meta.title.trim() || null : null,
  });
  socialPendingRef.current = socialCounts.pending_requests;

  const handlePublishPattern = useCallback(
    (pattern: PatternNote[], keyCount: number) => {
      setPublishPattern(pattern);
      setPublishKeyCount(keyCount);
      setModal("publishPreset");
    },
    [],
  );

  const copyPresetToClipboard = useCallback((pattern: PatternNote[]) => {
    pushClip({ kind: "notes", id: uid("clip"), notes: pattern });
    setImportNotice(
      t("app.copiedFromPreset", { count: pattern.length }),
    );
    setModal(null);
  }, [t]);

  const handleNew = useCallback(async (confirm = true, audioSource: File | null = null) => {
    if (confirm) {
      const confirmed = window.confirm(
        "Start a new map? This removes the current audio, background, notes and " +
          "timing from the editor.",
      );
      if (!confirmed) return;
    }

    let loadedAudio: LoadedFile | null = null;
    if (audioSource) {
      try {
        loadedAudio = await loadFile(audioSource);
      } catch (error) {
        const problem = describeImportFailure(error, t("app.loadAudioFailed"), t);
        setImportError(problem.message, problem.details);
        return;
      }
    }

    const fresh = makeDifficulty("Normal", 4);
    if (loadedAudio) fresh.audioFilename = loadedAudio.name;
    replaceProject({
      meta: DEFAULT_SONG_META,
      timingPoints: defaultTimingPoints(),
      difficulties: [fresh],
      audioFiles: loadedAudio ? { [loadedAudio.name]: loadedAudio } : {},
      needsSongHint: !loadedAudio,
    });
    setBgScope("mapset");
    setImportError(null);
    setSaveStatus(null);
    logProjectCreated();
    noteMappingEvent("map_created");

    if (loadedAudio) {
      setAutoTimeOpen(true);
      setAutoTimeStatus("idle");
      setAutoTimeResult(null);
    }
  }, [logProjectCreated, replaceProject, t, setSaveStatus, setImportError]);

  const [jumpToTimeOpen, setJumpToTimeOpen] = useState(false);
  useEditorHotkeys({
    addBookmark,
    announceShortcut,
    appSettingsRef,
    askBgScope,
    audioVolumeRef,
    currentTimeRef,
    editorKeybindsRef,
    handleSave,
    hasAudioRef,
    modalRef,
    playtestRef,
    projectStartedRef,
    redo,
    seekBookmark,
    setAppSettings,
    setAudioPlaybackRate,
    setAudioVolume,
    setJumpToTimeOpen,
    setView,
    setVolumeHudKey,
    setZenMode,
    showChromeRef,
    t,
    toggleAudio,
    undo,
    viewRef,
  });

  const close = useCallback(() => setModal(null), []);
  // An undoable edit means someone is mapping; counted at most weekly.
  useEffect(() => {
    if (canUndo) trackMapping();
  }, [canUndo]);

  const [accountReason, setAccountReason] = useState<AccountReason>("cloudSave");
  /**
   * A logged-out mapper reached for an account feature: explain, don't block.
   * The open map is saved first, which is what the prompt promises.
   */
  const askToLogIn = useCallback(
    (reason: AccountReason) => {
      if (projectStartedRef.current && canEditRef.current) void handleSave(true);
      setAccountReason(reason);
      setModal("account");
    },
    [canEditRef, handleSave, projectStartedRef],
  );
  // The web login leaves the page, so whichever button started it, the map is
  // saved here before it goes.
  useEffect(() => {
    setBeforeLogin(async () => {
      if (projectStartedRef.current) {
        if (canEditRef.current) await handleSave(true);
        if (!isDesktopApp()) rememberProjectForLogin(localProjectIdRef.current);
      }
      await flushRecovery();
    });
    return () => setBeforeLogin(null);
  }, [canEditRef, flushRecovery, handleSave, localProjectIdRef, projectStartedRef, setBeforeLogin]);
  // Back from the osu! login page: reopen the map that was open before it.
  useEffect(() => {
    const projectId = takeProjectAfterLogin();
    if (projectId) void loadLocalProject(projectId);
  }, [loadLocalProject]);
  // A desktop login finishes in the browser; the prompt has done its job.
  useEffect(() => {
    if (authUser && modal === "account") setModal(null);
  }, [authUser, modal]);
  // Back from connecting or confirming an account: show how it went where it
  // was started.
  useEffect(() => {
    if (authNotice?.context === "account") openSettings("Account");
  }, [authNotice, openSettings]);
  // The Discord bot's /link sends people to ?connect=discord: once signed in,
  // they land in Connected accounts and press Connect themselves.
  const connectRequestRef = useRef<boolean | null>(null);
  if (connectRequestRef.current === null) connectRequestRef.current = takeConnectRequest();
  useEffect(() => {
    if (!connectRequestRef.current || authLoading) return;
    connectRequestRef.current = false;
    if (authUser) {
      clearConnectRequest();
      openSettings("Account");
    } else {
      authLogin();
    }
  }, [authLoading, authLogin, authUser, openSettings]);

  // The Tools dialog is the only reader of these counts.
  const toolsOpen = modal === "tools";
  const holds = useMemo(
    () => (toolsOpen ? active.notes.filter((n) => n.endTime !== undefined).length : 0),
    [toolsOpen, active.notes],
  );

  /** Rice and hold counts inside the current selection, for the Tools panel. */
  const selectionCounts = useMemo(() => {
    const ids = selectionRange?.ids;
    if (!toolsOpen || !ids?.size) return { rice: 0, holds: 0 };
    let rice = 0;
    let holdCount = 0;
    for (const n of active.notes) {
      if (!ids.has(n.id)) continue;
      if (n.endTime !== undefined && n.endTime > n.startTime) holdCount++;
      else rice++;
    }
    return { rice, holds: holdCount };
  }, [toolsOpen, active.notes, selectionRange]);

  const [laneFlash, setLaneFlash] = useState<{ column: number; at: number } | null>(null);
  const flashColumn = useCallback(
    (column: number) => setLaneFlash({ column, at: performance.now() }),
    [],
  );

  const cropInfo = useMemo(() => {
    const start = active.trimStartMs ?? 0;
    const hasEnd = active.trimEndMs !== undefined;
    const end = active.trimEndMs ?? Infinity;
    const trimActive = start > 0.5 || hasEnd;
    let remove = 0;
    let clamp = 0;
    if (trimActive && toolsOpen) {
      for (const n of active.notes) {
        if (n.startTime < start - 0.5 || n.startTime > end + 0.5) remove++;
        else if (hasEnd && n.endTime !== undefined && n.endTime > end + 0.5)
          clamp++;
      }
    }
    return { trimActive, remove, clamp };
  }, [toolsOpen, active.notes, active.trimStartMs, active.trimEndMs]);
  const installAvailable = useInstallAvailable() && !isStandalone();
  const paletteCommands = buildPaletteCommands({
    active,
    addDifficulty,
    appSettings,
    askToLogIn,
    applyCopyHitsoundsToAll,
    audio,
    audioFile,
    authUser,
    beginExternalEdit,
    canEdit,
    canExport,
    canRedo,
    canUndo,
    cloudProjectId,
    editorKeybinds,
    eligibleRefs,
    exitPlaytest,
    exporting,
    featureFlags,
    getCurrentTime,
    handleCloudSave,
    handleExportBackground,
    handleExportMcz,
    handleExportOsu,
    handleExportOsz,
    handleExportQp,
    handleExportSm,
    handleLoadFromOsu,
    handleSave,
    handleSendToOsu,
    handleSyncToOsu,
    hasBackground: !!activeBg,
    hasMalodyDifficulty,
    hasQuaverDifficulty,
    hasProject,
    hitsoundTargets,
    importingMap,
    installAvailable,
    openAiMod,
    openMapCard,
    openSettings,
    osuApp,
    osuBusy,
    playtest,
    redo,
    referenceDiff,
    setAppSettings,
    setAutoTimeOpen,
    setCommentsOpen,
    setExitConfirm,
    setJumpToTimeOpen,
    setLayoutEditing,
    setPanelsArranging,
    setModal,
    setPackCreatorOpen,
    setReferenceId,
    setShowHomeConfirm,
    setZenMode,
    startPlaytest,
    t,
    toggleAudio,
    toggleWaveformOverlay,
    undo,
    waveform,
    zenMode,
  });

  const phoneCommands = [
    ...paletteCommands.map(command => {
      if (command.id === "undo") return { ...command, label: t("mobile.undo") };
      if (command.id === "redo") return { ...command, label: t("mobile.redo") };
      if (command.id === "difficulty-panel") return { ...command, label: t("diffSidebar.title"), run: () => setPhonePanel("difficulties") };
      if (command.id === "bottom-timeline") return { ...command, label: t("mobile.timeline"), run: () => setPhonePanel("timeline") };
      if (command.id === "zen") return { ...command, label: phoneFocus ? t("mobile.leaveFocus") : t("mobile.focus"), run: () => setPhoneFocus(value => !value) };
      return command;
    }),
    ...(hasProject ? [
      { id: "phone-statistics", label: t("mobile.statistics"), group: t("palette.group.view"), run: () => setPhonePanel("statistics") },
      { id: "phone-selection", label: t("mobile.selectionActions"), group: t("palette.group.edit"), disabled: !selectionRange?.count, run: () => phoneEditorRef.current?.openPanel("selection") },
      { id: "phone-select-all", label: t("mobile.selectAll"), group: t("palette.group.edit"), run: () => phoneEditorRef.current?.selectAll() },
      { id: "phone-clear-selection", label: t("mobile.clearSelection"), group: t("palette.group.edit"), disabled: !selectionRange?.count, run: () => phoneEditorRef.current?.clearSelection() },
      { id: "phone-copy", label: t("common.copy"), group: t("palette.group.edit"), disabled: !selectionRange?.count, run: () => phoneEditorRef.current?.copy() },
      { id: "phone-cut", label: t("mobile.cut"), group: t("palette.group.edit"), disabled: !canEdit || !selectionRange?.count, run: () => phoneEditorRef.current?.cut() },
      { id: "phone-clipboard", label: t("mobile.clipboard"), group: t("palette.group.edit"), run: () => phoneEditorRef.current?.openPanel("clipboard") },
      { id: "phone-hitsounds", label: t("hitsoundBar.title"), group: t("palette.group.edit"), run: () => phoneEditorRef.current?.openPanel("hitsounds") },
      { id: "phone-playfield", label: t("mobile.view"), group: t("palette.group.view"), run: () => phoneEditorRef.current?.openPanel("view") },
    ] : []),
  ];
  const renderTimeline = (dock?: { edge: DockEdge }) => (<MemoizedBottomTimeline
                docked={!!dock}
                edge={dock?.edge ?? "bottom"}
                upscroll={appSettings.upscroll}
                waveform={waveform}
                notes={active.notes}
                timingPoints={activeTimingPoints}
                selectedTimingIds={modal === "timing" ? timingSelection : undefined}
                svBpmScroll={appSettings.bpmAffectsScroll}
                simplified={appSettings.simplifyBottomTimeline}
                previewTime={active.previewTime}
                duration={audio.duration}
                getCurrentTime={getCurrentTime}
                getVisualCurrentTime={getVisualCurrentTime}
                isVisualSeekActive={isVisualSeekActive}
                isPlaying={audio.isPlaying}
                seekSignal={audio.seekSignal}
                smoothScrolling={appSettings.smoothScrolling}
                onSeek={seekAudio}
                sensitivity={appSettings.waveformSensitivity}
                onSensitivity={setWaveformSensitivity}
                revealWaveform={hasProject}
                peers={collab.peers}
                comments={activeCommentMarkers}
                onCommentClick={openTimelineComment}
                bookmarks={active.bookmarks}
                bookmarkLabels={active.bookmarkLabels}
                loopRange={activeBookmarkLoop}
                loopEnabled={activeBookmarkLoop?.enabled}
                onSetPreviewPoint={canEdit ? setPreviewPoint : undefined}
                onAddBookmark={canEdit ? addBookmark : undefined}
                onRenameBookmark={canEdit ? renameBookmark : undefined}
                onRemoveBookmark={canEdit ? removeBookmark : undefined}
                onPreviousBookmark={seekPreviousBookmark}
                onNextBookmark={seekNextBookmark}
                onSetLoopStart={setBookmarkLoopStart}
                onSetLoopEnd={setBookmarkLoopEnd}
                onToggleLoop={toggleBookmarkLoop}
                onClearLoop={clearBookmarkLoop}
                trimStart={active.trimStartMs}
                trimEnd={active.trimEndMs}
                fadeIn={active.fadeInMs}
                fadeOut={active.fadeOutMs}
                onSetTrimStart={canEdit ? setTrimStart : undefined}
                onSetTrimEnd={canEdit ? setTrimEnd : undefined}
                onSetFadeIn={canEdit ? setFadeIn : undefined}
                onSetFadeOut={canEdit ? setFadeOut : undefined}
              />);
  const fullTimeline = renderTimeline();
  const phoneDifficultyBrowser = (<MemoizedDifficultySidebar
                  mobile
                  onOpenComments={commentsAvailable ? openDifficultyComments : undefined}
                  difficulties={difficulties}
                  activeId={active.id}
                  onSelect={(id, keepOpen) => { setActiveId(id); if (!keepOpen) setPhonePanel(null); }}
                  onAdd={addDifficulty}
                  onDuplicate={duplicateDifficulty}
                  onCopy={copyDifficulty}
                  onDelete={queueDifficultyDelete}
                  onRename={renameDifficulty}
                  onCreateRate={createRateDifficulty}
                  canEdit={canEdit}
                  timingPoints={activeTimingPoints}
                  songDurationMs={audio.duration > 0 ? audio.duration : null}
                  peers={liveEnabled ? collab.peers : undefined}
                  onFlashColumn={flashColumn}
                />);

  const renderHeader = (dock?: { rail: boolean }) => (
    <AppHeader
        docked={!!dock}
        rail={dock?.rail ?? false}
        phone={phoneViewport ? { title: hasProject ? displaySong(meta, preferOriginalMetadata) : "Cascade", menuOpen: phoneMenuOpen, onMenuOpen: setPhoneMenuOpen, openDifficulties: () => setPhonePanel("difficulties"), commands: phoneCommands } : undefined}
        active={active}
        appSettings={appSettings}
        askToLogIn={askToLogIn}
        authUser={authUser}
        beginExternalEdit={beginExternalEdit}
        canEdit={canEdit}
        canExport={canExport}
        canRedo={canRedo}
        canUndo={canUndo}
        cloudOwnerId={cloudOwnerId}
        cloudProjectId={cloudProjectId}
        cloudSaveStatus={cloudSaveStatus}
        collab={collab}
        commentUnreadCount={commentUnreadCount}
        commentOpenCount={commentOpenCount}
        dismissInboxNotification={dismissInboxNotification}
        exporting={exporting}
        featureFlags={featureFlags}
        handleCloudSave={handleCloudSave}
        handleExportBackground={handleExportBackground}
        handleExportMcz={handleExportMcz}
        handleExportOsu={handleExportOsu}
        handleExportOsz={handleExportOsz}
        handleExportQp={handleExportQp}
        handleExportSm={handleExportSm}
        handleLoadFromOsu={handleLoadFromOsu}
        handleSave={handleSave}
        handleSendToOsu={handleSendToOsu}
        handleSyncToOsu={handleSyncToOsu}
        hasBackground={!!activeBg}
        hasMalodyDifficulty={hasMalodyDifficulty}
        hasQuaverDifficulty={hasQuaverDifficulty}
        hasProject={hasProject}
        historyCurrent={historyCurrent}
        historyEntries={historyEntries}
        historyPanel={historyPanel}
        importingMap={importingMap}
        jumpHistory={jumpHistory}
        liveEnabled={liveEnabled}
        markInboxAllRead={markInboxAllRead}
        markInboxNotificationRead={markInboxNotificationRead}
        markInboxNotificationUnread={markInboxNotificationUnread}
        menuMusic={menuMusic}
        modal={modal}
        myRole={myRole}
        notifications={notifications}
        notificationsError={notificationsError}
        notificationsLoading={notificationsLoading}
        openAiMod={openAiMod}
        aiModErrors={aiModErrors}
        openInboxNotification={openInboxNotification}
        openMapCard={openMapCard}
        openSettings={openSettings}
        osuApp={osuApp}
        osuBusy={osuBusy}
        packCreatorOpen={packCreatorOpen}
        preferOriginalMetadata={preferOriginalMetadata}
        redo={redo}
        refreshNotifications={refreshNotifications}
        saveErrorDetail={saveErrorDetail}
        saveStatus={saveStatus}
        setCommentsOpen={setCommentsOpen}
        setHistoryPanel={setHistoryPanel}
        setModal={setModal}
        setShowHomeConfirm={setShowHomeConfirm}
        sharedSlug={sharedSlug}
        social={
          featureFlags.social && authUser
            ? {
                unreadMessages: socialCounts.unread_messages,
                pendingRequests: socialCounts.pending_requests,
                open: openSocialTarget,
              }
            : null
        }
        showHeader={showHeader}
        undo={undo}
      />
  );
  // Where the editor's panels go is the user's (Appearance → Arrange panels);
  // what each one needs is described further down.
  const arrangingPanels = panelsArranging && hasProject && !playtest.active;

  // The small widgets in the playfield's corners. Each has its own switch; while
  // arranging, a switched-off one still holds its place, invisibly, so its tile
  // has somewhere to sit.
  const cornerSwitch: Record<CornerWidgetId, boolean> = {
    pp: appSettings.showPpCounter,
    receptors: appSettings.showReceptorsChip,
    tools: appSettings.showToolSwitcher,
  };
  const ppAvailable = !!audioFile && hasProject && !zenMode && !phoneViewport && !playtest.active;
  // Anything that could move a corner widget, so each can glide to its new place.
  const cornerMoveKey = [
    JSON.stringify(appSettings.editorCorners),
    cornerSwitch.pp,
    cornerSwitch.receptors,
    cornerSwitch.tools,
    ppAvailable,
    zenMode,
    playtest.active,
    arrangingPanels,
  ].join("|");
  const renderCornerWidget = useCallback(
    (id: CornerWidgetId, node: ReactNode, available: boolean, interactive = true) => {
      const shown = available && cornerSwitch[id];
      if (!shown && !arrangingPanels) return null;
      const { corner, index } = locateCornerWidget(appSettings.editorCorners, id);
      return (
        <CornerWidget
          id={id}
          slot={cornerSlots?.[corner] ?? null}
          order={index}
          hidden={!shown}
          interactive={interactive}
          moveKey={cornerMoveKey}
        >
          {node}
        </CornerWidget>
      );
    },
    // cornerMoveKey covers the switches and the layout.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [cornerSlots, cornerMoveKey],
  );
  const renderEditorCorner = useCallback(
    (id: "receptors" | "tools", node: ReactNode, available: boolean) =>
      renderCornerWidget(id, node, available, id !== "receptors"),
    [renderCornerWidget],
  );
  // Things that share a top corner with the widgets (the reference picker, the
  // selection panel, the clipboard) step down past however tall they stack.
  const cornerOffset = (corner: "top-left" | "top-right") =>
    cornerHeights[corner] > 0 ? `calc(${cornerHeights[corner]}px + 0.75rem)` : "0px";

  const renderCommentsPanel = () =>
    commentsProjectId && commentsMe ? (
      <Suspense fallback={null}>
        <CommentsPanel
          key={commentsProjectId}
          data={projectComments}
          me={commentsMe}
          projectId={commentsProjectId}
          ownerId={commentsOwnerId}
          canModerate={!cloudProjectId || myRole === "owner" || myRole === "editor"}
          difficulties={difficulties}
          activeDiffId={active.id}
          onSelectDifficulty={setActiveId}
          currentTimeMs={audio.currentTime}
          getSelectionTimestamp={
            selectionRange
              ? () => formatOsuTimestamp(active.notes.filter((n) => selectionRange.ids.has(n.id)))
              : undefined
          }
          onTimestamp={goToCommentTimestamp}
          onClose={() => setCommentsOpen(false)}
          open={commentsOpen}
          focus={commentFocus}
          showEditorComments={appSettings.showEditorComments}
          onShowEditorCommentsChange={(visible) => setAppSettings((settings) => ({ ...settings, showEditorComments: visible }))}
        />
      </Suspense>
    ) : null;
  const centerView = (
          <HudPreviewViewport
            editing={playtest.hudEditing}
            phone={phoneViewport}
            footer={
              playtest.hudEditing ? (
                <HudScrubber
                  getCurrentTime={playtestGameplayTime}
                  duration={audio.duration}
                  onSeek={(ms) => startPlaytest(ms, { hudEditing: true })}
                />
              ) : undefined
            }
          >
            {(previewScale) => <>
            {exclusiveAudio && audio.nativeAudio.fallbackReason && <div role="status" className="absolute right-3 top-2 z-20 max-w-sm rounded-lg border border-amber-300/20 bg-ink-900/95 px-3 py-2 text-[11px] text-amber-200">{t("app.sharedAudio", { reason: audio.nativeAudio.fallbackReason })} <button className="underline" onClick={() => { pauseAudio(); setModal("audioSetup"); }}>{t("app.audioSetup")}</button></div>}
            <div className={`flex h-full w-full ${phoneViewport && referenceDiff ? "phone-comparison" : ""}`}>
            <div
              className="editor-main relative min-w-0 flex-1"
              // What else sits in a top corner steps down past the corner widgets.
              style={
                {
                  "--hud-top-left": cornerOffset("top-left"),
                  "--hud-top-right": cornerOffset("top-right"),
                } as CSSProperties
              }
            >
            {hasProject ? (
              <MemoizedManiaEditor
                mobile={phoneViewport}
                touchMode={phoneTool}
                controlsRef={phoneEditorRef}
                onPlaytestTouchPress={pressTouch}
                onPlaytestTouchRelease={releaseTouch}
                laneColourScheme={appSettings.colourblindLanes ? "colourblind" : "default"}
                snapColours={appSettings.snapColouredNotes}
                laneFlash={laneFlash}
                key={active.id}
                patternTitle={displaySong(meta, preferOriginalMetadata, " – ")}
                difficultyName={active.name}
                comments={commentsAvailable ? activeCommentMarkers : undefined}
                commentOwnerId={commentsOwnerId}
                onOpenComment={appSettings.showEditorComments ? openEditorComment : undefined}
                timestampRequest={commentTimestamp?.difficultyId === active.id ? commentTimestamp.stamp : null}
                onTimestampHandled={acknowledgeCommentTimestamp}
                onOpenDifficultyComments={commentsAvailable ? () => openDifficultyComments(active.id) : undefined}
                notes={active.notes}
                keyCount={active.keyCount}
                timingPoints={activeTimingPoints}
                previewTime={active.previewTime}
                bookmarks={active.bookmarks}
                view={editorView}
                getCurrentTime={getEditorCurrentTime}
                getVisualCurrentTime={getEditorVisualCurrentTime}
                isVisualSeekActive={isVisualSeekActive}
                isPlaying={editorCanvasPlaying}
                seekSignal={audio.seekSignal}
                backgroundUrl={activeBg?.url ?? null}
                backgroundKey={
                  activeBg
                    ? `${activeBg.blob.size}:${activeBg.blob.type}`
                    : null
                }
                videoUrl={activeVideo?.url ?? null}
                videoOffsetMs={active.videoOffsetMs ?? 0}
                playbackRate={audio.playbackRate}
                timeScale={activeRate}
                dimBackground={playfieldLayout.backgroundDim}
                backgroundBlur={appSettings.backgroundBlur}
                skin={activeSkin}
                skinStageArt={appSettings.skinStageArt}
                skinLaneCover={appSettings.skinLaneCover}
                osuLayout={osuLayoutActive}
                osuScale={playtestSettings.skinScale}
                skinHudPlacements={playtestSettings.skinHud}
                skinHudBoxesRef={skinHudBoxesRef}
                hudPreview={playtest.hudEditing}
                playtestScore={playtest.active ? playtestScore : undefined}
                osuHud={osuHud}
                barlines={playtestBarlines}
                playfieldScale={playfieldLayout.scale}
                noteHeightScale={playfieldLayout.noteHeightScale}
                longNoteBodyScale={playfieldLayout.longNoteBodyScale}
                smoothScrolling={appSettings.smoothScrolling}
                showTimingLines={appSettings.showTimingLines}
                upscroll={playtest.active ? playfieldUpscroll : appSettings.upscroll}
                svPreview={
                  hasSv(activeTimingPoints, {
                    bpmScroll: appSettings.bpmAffectsScroll,
                  }) &&
                  (playtest.active ||
                    (appSettings.svPreviewPlayback && audio.isPlaying))
                }
                svBpmScroll={appSettings.bpmAffectsScroll}
                onSelectionRange={setSelectionRange}
                editorKeybinds={editorKeybinds}
                zenMode={zenMode || playtest.active}
                onPlaceNote={placeNote}
                onDeleteNote={deleteNote}
                onAddNotes={addNotes}
                onDeleteNotes={deleteNotes}
                onMoveNotes={moveNotes}
                onView={setView}
                onSeek={seekAudio}
                currentHitSound={currentHitSound}
                currentSampleSet={currentSampleSet}
                onCurrentHitSound={setCurrentHitSound}
                onCurrentSampleSet={setCurrentSampleSet}
                hitsoundSources={hitsoundSources}
                onCopyHitsounds={applyCopyHitsounds}
                onCopyHitsoundsToAll={
                  hitsoundTargets.length ? applyCopyHitsoundsToAll : undefined
                }
                onPublishPattern={
                  appSettings.showPatternTools &&
                  authUser &&
                  featureFlags.preset_publishing
                    ? handlePublishPattern
                    : undefined
                }
                onPasteDifficulty={pasteDifficulty}
                readOnly={!canEdit}
                playtestMode={playtest.active}
                playfieldBoundsRef={playfieldBoundsRef}
                viewportChannel={mapOverviewShown ? editorViewport : undefined}
                heldLnIdsRef={playtestHoldingView}
                consumedIdsRef={playtestHiddenView}
                droppedIdsRef={playtestDroppedView}
                pressedColumnsRef={playtestPressedColumnsRef}
                hitPosition={playfieldLayout.hitPosition}
                hitLight={appSettings.hitLight}
                waveformOverlay={appSettings.showWaveform ? waveform : null}
                waveformTransparency={appSettings.waveformTransparency}
                onToggleWaveformOverlay={toggleWaveformOverlay}
                missWindowMs={playtestWindows.hit50}
                hideHints={phoneViewport || playtest.active}
                renderCorner={renderEditorCorner}
                songEndMs={audio.duration}
                trimStartMs={active.trimStartMs}
                trimEndMs={active.trimEndMs}
              />
            ) : sharedSlug ? (
              <SharedMapPage
                slug={sharedSlug}
                onOpen={openSharedMap}
                cascadeTag={appSettings.addCascadeTag}
                hitsounds={appSettings.hitsoundsEnabled}
              />
            ) : (
              <OpenPlayerContext.Provider value={featureFlags.social ? playerActions : null}>
              <StartScreen
                music={menuMusic}
                players={appSettings.showMenuPlayers ? onlinePlayers : []}
                onOpenChange={setMenuOpen}
                onMyMaps={() => setModal("myProjects")}
                onNewMap={() => setModal("newMap")}
                onPackCreator={() => setPackCreatorOpen(true)}
                onTryMaps={() => setModal("sampleMaps")}
                onImport={() => setModal("import")}
                onSettings={() => openSettings()}
                onExit={
                  canExitDesktop() ? () => setExitConfirm(true) : undefined
                }
                osuBanner={osuBanner}
                logoHitsoundVolume={
                  appSettings.hitsoundsEnabled
                    ? appSettings.hitsoundVolume * outputVolume
                    : 0
                }
                logoSamples={appSettings.logoSkinHitsounds ? "skin" : "menu"}
                skinHitsounds={skin?.hitsounds ?? null}
                menuBackgroundUrl={menuBackgroundUrl}
                editorKeybinds={editorKeybinds}
                menuTips={appSettings.menuTipsEnabled}
                preferOriginalMetadata={preferOriginalMetadata}
                trackTitleHeld={introCovering}
              >
                <LandingCopy />
              </StartScreen>
              </OpenPlayerContext.Provider>
            )}
            {hasProject && layoutEditing && !playtest.active && (
              <EditorLayoutOverlay
                settings={appSettings}
                scrollSpeed={view.scrollSpeed}
                playfieldBoundsRef={playfieldBoundsRef}
                onPatch={(patch) => setAppSettings((value) => ({ ...value, ...patch }))}
                onScrollSpeed={(scrollSpeed) =>
                  setView((value) => ({ ...value, scrollSpeed }))
                }
                onDone={() => setLayoutEditing(false)}
              />
            )}
            {hasProject && !zenMode && !playtest.active && eligibleRefs.length > 0 && (
              // Sits in the editor's left tool column, under the edit/select
              // switch; the selection panel moves down to make room for it
              // (see .editor-main in index.css).
              <div className="reference-picker float-chip absolute left-3 top-[calc(0.75rem+var(--hud-top-left,0px))] z-30 p-0.5 transition-[top] duration-300 ease-[var(--ease-emphasized)]">
                <Menu
                  className="!h-6 !px-2 !text-xs"
                  label={
                    referenceDiff ? t("app.refShort", { name: referenceDiff.name }) : t("app.reference")
                  }
                  items={[
                    ...eligibleRefs.map((d) => ({
                      label: `${d.name} (${d.keyCount}K)`,
                      onClick: () => setReferenceId(d.id),
                    })),
                    ...(referenceDiff
                      ? [
                          { separator: true as const },
                          {
                            label: t("app.referenceOff"),
                            danger: true,
                            onClick: () => setReferenceId(null),
                          },
                        ]
                      : []),
                  ]}
                />
              </div>
            )}
            </div>
            <div
              className={`reference-playfield relative h-full shrink-0 overflow-hidden border-l border-ink-700 transition-[width] duration-300 ease-out ${
                referenceDiff ? "w-1/2" : "w-0"
              }`}
              aria-hidden={!referenceDiff}
            >
              {referenceDiff && (
                <>
                  <div className="pointer-events-none h-full w-full opacity-60">
                    <MemoizedManiaEditor
                      mobile={phoneViewport}
                      laneColourScheme={appSettings.colourblindLanes ? "colourblind" : "default"}
                      snapColours={appSettings.snapColouredNotes}
                      notes={referenceDiff.notes}
                      keyCount={referenceDiff.keyCount}
                      timingPoints={referenceTimingPoints}
                      previewTime={referenceDiff.previewTime}
                      view={view}
                      getCurrentTime={getCurrentTime}
                      getVisualCurrentTime={getVisualCurrentTime}
                      isVisualSeekActive={isVisualSeekActive}
                      isPlaying={editorCanvasPlaying}
                      seekSignal={audio.seekSignal}
                      backgroundUrl={null}
                      videoUrl={null}
                      dimBackground={appSettings.dimBackground}
                      backgroundBlur={appSettings.backgroundBlur}
                      skin={referenceSkin}
                      skinStageArt={appSettings.skinStageArt}
                      skinLaneCover={appSettings.skinLaneCover}
                      playfieldScale={appSettings.playfieldScale}
                      noteHeightScale={appSettings.noteHeightScale}
                      longNoteBodyScale={appSettings.longNoteBodyScale}
                      smoothScrolling={appSettings.smoothScrolling}
                      showTimingLines={appSettings.showTimingLines}
                      upscroll={appSettings.upscroll}
                      svPreview={
                        hasSv(referenceTimingPoints, {
                          bpmScroll: appSettings.bpmAffectsScroll,
                        }) &&
                        appSettings.svPreviewPlayback &&
                        audio.isPlaying
                      }
                      svBpmScroll={appSettings.bpmAffectsScroll}
                      zenMode={zenMode}
                      onPlaceNote={noop}
                      onDeleteNote={noop}
                      onAddNotes={noop}
                      onDeleteNotes={noop}
                      onMoveNotes={noop}
                      onView={noop}
                      onSeek={noop}
                      currentHitSound={0}
                      currentSampleSet={0}
                      onCurrentHitSound={noop}
                      onCurrentSampleSet={noop}
                      readOnly
                      keyboardShortcuts={false}
                      hideHints
                      hideClipboard
                    />
                  </div>
                  <div className="absolute left-2 top-2 z-20 rounded border border-white/10 bg-ink-900/65 px-2 py-0.5 text-[11px] font-medium text-slate-200 shadow backdrop-blur-xl">
                    {t("app.referenceBadge", { name: referenceDiff.name, keys: referenceDiff.keyCount })}
                  </div>
                </>
              )}
            </div>
            </div>
            {mapOverviewShown && (
              // Its own boundary: loading the chunk must not blank the editor.
              <Suspense fallback={null}>
                <MemoizedMapOverview
                  notes={active.notes}
                  keyCount={active.keyCount}
                  timingPoints={activeTimingPoints}
                  durationMs={audio.duration}
                  upscroll={appSettings.upscroll}
                  snapDivisor={view.snapDivisor}
                  snapColours={appSettings.snapColouredNotes}
                  laneColourScheme={appSettings.colourblindLanes ? "colourblind" : "default"}
                  selectedIds={selectionRange?.ids ?? null}
                  viewport={editorViewport}
                  getCurrentTime={getEditorCurrentTime}
                  playfieldBoundsRef={playfieldBoundsRef}
                  layout={appSettings.mapOverview}
                  onLayout={patchMapOverview}
                  onSeek={seekAudio}
                  onClose={closeMapOverview}
                />
              </Suspense>
            )}
            {hasProject && playtest.active && (
              <PlaytestOverlay
                editing={playtest.hudEditing}
                previewScale={previewScale}
                savedSkinNames={skinLibrary.map((saved) => saved.name)}
                hitLight={appSettings.hitLight}
                onHitLight={(hitLight) => setAppSettings((s) => ({ ...s, hitLight }))}
                onPatch={(patch) => setAppSettings((s) => ({ ...s, playtest: { ...s.playtest, ...(phoneViewport ? phoneHudPatch(s.playtest, patch) : patch) } }))}
                playfieldBoundsRef={playfieldBoundsRef}
                npsGraph={
                  <MemoizedPlaytestNpsGraph
                    embedded
                    notes={playtestRunNotes}
                    durationMs={audio.duration}
                    getCurrentTime={getEditorCurrentTime}
                    active={playtest.active}
                    running={!playtest.paused && !playtest.ended && playtest.countdownEndsAt === null}
                    label={t("runStats.nps")}
                    peakLabel={t("runStats.peakShort")}
                  />
                }
                runStats={
                  <PlaytestRunStats
                    embedded
                    store={playtestScore}
                    notes={playtestRunNotes}
                    durationMs={audio.duration}
                    getCurrentTime={getEditorCurrentTime}
                    autoplay={playtest.autoplay}
                    autoplaySummary={autoplaySummary}
                    humanized={!playtest.hudEditing && playtestSettings.humanize.enabled}
                    showNps={!hudSettings.showNpsGraph}
                    skillProfile={skillProfile}
                    skillEnabled
                  />
                }
                store={playtestScore}
                ended={playtest.ended}
                paused={playtest.paused}
                countdownEndsAt={playtest.countdownEndsAt}
                settings={hudSettings}
                windows={playtestWindows}
                getCurrentTime={playtestGameplayTime}
                hitLineFromEdge={PLAYTEST_HIT_LINE_FROM_EDGE + playfieldLayout.hitPosition}
                upscroll={playfieldUpscroll}
                skin={playtestLook}
                osuLayout={osuLayoutActive}
                skinHudBoxesRef={skinHudBoxesRef}
                healthHistory={playtestScore.getHealthHistory}
                beatmap={{
                  artist: meta.artist,
                  title: meta.title,
                  difficulty: active.name,
                  creator: meta.creator,
                }}
                player={authUser?.username ?? null}
                backgroundUrl={activeBg?.url ?? null}
                skipTarget={playtest.skipTarget}
                onSkip={skipPlaytestIntro}
                keyCount={active.keyCount}
                heldKeys={heldPlaytestKeys}
                onContinue={resumePlaytest}
                onRetry={restartPlaytest}
                onReturn={exitPlaytest}
                onSettings={() => openSettings("Playtest")}
              />
            )}
            {hasProject && (phoneViewport || coarsePointer) && playtest.active && !playtest.hudEditing && <PhonePlaytestControls tablet={!phoneViewport} keyCount={active.keyCount} paused={playtest.paused} ended={playtest.ended} autoplay={playtest.autoplay} ready={playtest.countdownEndsAt === null && !playtest.paused && !playtest.ended} heldKeys={heldPlaytestKeys} keys={playtestSettings.keybinds[active.keyCount] ?? []} onPause={togglePlaytestPause} onReturn={exitPlaytest} onTools={phoneViewport ? () => { if (!playtest.paused) togglePlaytestPause(); setPhoneMenuOpen(true); } : undefined} onAutoplay={toggleAutoplay} onPress={pressTouch} onRelease={releaseTouch} />}
            {askToRotate && <RotatePrompt onPlayUpright={() => setPlayUpright(true)} onBack={exitPlaytest} />}
            {hasProject && <CornerStacks onSlots={setCornerSlots} onHeights={onCornerHeights} />}
            {hasProject &&
              renderCornerWidget(
                "pp",
                <MemoizedPPCounter
                  notes={active.notes}
                  keyCount={active.keyCount}
                  playbackRate={audio.playbackRate}
                  onPlaybackRateChange={setAudioPlaybackRate}
                />,
                ppAvailable,
              )}
            {/* On a phone there is no dock: the panel covers the screen. */}
            {phoneViewport && commentsAvailable && commentsOpen && (
              <div className="comments-sidebar absolute right-0 top-0 z-40 flex h-full w-80">
                {renderCommentsPanel()}
              </div>
            )}
            </>}
          </HudPreviewViewport>
  );
  // While arranging, a panel only reads as hidden when its own switch is off,
  // not because zen mode or an empty map has it out of the way.
  const dockChrome = showChrome || arrangingPanels;
  const dockRem = 16 * appSettings.uiScale;
  // Small widgets in the playfield's corners, picked up while arranging but
  // only ever landing in a corner, stacked with whatever else is there.
  const cornerSpec = (
    id: CornerWidgetId,
    label: string,
    setting: "showPpCounter" | "showReceptorsChip" | "showToolSwitcher",
  ): DockCornerSpec => ({
    id,
    label,
    icon: <DockPanelIcon id={id} />,
    ...locateCornerWidget(appSettings.editorCorners, id),
    visible: cornerSwitch[id],
    onToggleVisible: (visible) => setAppSettings((s) => ({ ...s, [setting]: visible })),
    onMove: (corner, index) =>
      setAppSettings((s) => ({
        ...s,
        editorCorners: moveCornerWidget(s.editorCorners, id, corner, index),
      })),
  });
  const dockCorners: DockCornerSpec[] = [
    cornerSpec("pp", t("dock.speedPp"), "showPpCounter"),
    cornerSpec("receptors", t("dock.receptors"), "showReceptorsChip"),
    cornerSpec("tools", t("dock.tools"), "showToolSwitcher"),
  ];
  const dockPanels: DockPanelSpec[] = [
    {
      id: "header",
      label: t("dock.header"),
      icon: <DockPanelIcon id="header" />,
      visible: showHeader || arrangingPanels,
      // Over the start screen it floats, as it always has.
      overlay: !hasProject,
      keepMounted: true,
      cross: { horizontal: "measure", vertical: 13.5 * dockRem },
      length: { horizontal: "fill", vertical: "fill" },
      render: (orientation) => renderHeader({ rail: orientation === "vertical" }),
    },
    {
      id: "transport",
      label: t("dock.transport"),
      icon: <DockPanelIcon id="transport" />,
      visible: dockChrome,
      cross: { horizontal: "measure", vertical: 13.5 * dockRem },
      length: { horizontal: "fill", vertical: "measure" },
      render: (orientation) => (
        <Suspense fallback={null}>
              <TransportBar
                docked
                vertical={orientation === "vertical"}
                audio={audio}
                view={view}
                onView={setView}
                jumpOpen={jumpToTimeOpen}
                onJumpOpenChange={setJumpToTimeOpen}
                getSelectionTimestamp={
                  selectionRange
                    ? () =>
                        formatOsuTimestamp(
                          active.notes.filter((n) => selectionRange.ids.has(n.id)),
                        )
                    : undefined
                }
                onPlaytest={
                  featureFlags.playtest
                    ? () => startPlaytest(getCurrentTime())
                    : undefined
                }
                playtestDisabled={!audioFile}
                playtestKey={editorKeyLabel(editorKeybinds.playtestToggle)}
                playDisabled={!audioFile}
                playKey={editorKeyLabel(editorKeybinds.playPause)}
              />
        </Suspense>
      ),
    },
    {
      id: "difficulties",
      label: t("dock.difficulties"),
      icon: <DockPanelIcon id="difficulties" />,
      visible: dockChrome && diffPanelOpen,
      onToggleVisible: (visible) =>
        setAppSettings((s) => ({ ...s, difficultyPanelOpen: visible })),
      cross: { horizontal: "measure", vertical: 15 * dockRem },
      length: { horizontal: "fill", vertical: "fill" },
      tab: showChrome
        ? {
            open: diffPanelOpen,
            label: { open: t("diffSidebar.collapse"), closed: t("diffSidebar.expand") },
            onToggle: () =>
              setAppSettings((s) => ({ ...s, difficultyPanelOpen: !diffPanelOpen })),
          }
        : undefined,
      render: (orientation) => (
        <Suspense fallback={null}>
                <MemoizedDifficultySidebar
                  docked
                  orientation={orientation}
                  onOpenComments={commentsAvailable ? openDifficultyComments : undefined}
                  difficulties={difficulties}
                  activeId={active.id}
                  onSelect={setActiveId}
                  onAdd={addDifficulty}
                  onDuplicate={duplicateDifficulty}
                  onCopy={copyDifficulty}
                  onDelete={queueDifficultyDelete}
                  onRename={renameDifficulty}
                  onCreateRate={createRateDifficulty}
                  canEdit={canEdit}
                  timingPoints={activeTimingPoints}
                  songDurationMs={audio.duration > 0 ? audio.duration : null}
                  peers={liveEnabled ? collab.peers : undefined}
                  onFlashColumn={flashColumn}
                />
        </Suspense>
      ),
    },
    {
      id: "comments",
      label: t("dock.comments"),
      icon: <DockPanelIcon id="comments" />,
      visible: dockChrome && commentsAvailable && commentsOpen,
      onToggleVisible: commentsAvailable ? setCommentsOpen : undefined,
      // Holds the channel, filter and a review being written.
      keepMounted: true,
      cross: { horizontal: 18 * dockRem, vertical: 21 * dockRem },
      length: { horizontal: "fill", vertical: "fill" },
      // A button for the panel on its inner edge, the same as the header's.
      tab:
        showChrome && commentsAvailable
          ? {
              open: commentsOpen,
              label: { open: t("comments.close"), closed: t("comments.open") },
              onToggle: () => setCommentsOpen((v) => !v),
              icon: <CommentIcon />,
              badge:
                commentOpenCount || commentUnreadCount ? (
                  <span className={commentUnreadCount ? HEADER_BADGE : HEADER_BADGE_QUIET}>
                    <BadgeCount count={commentOpenCount || commentUnreadCount} cap={9} />
                  </span>
                ) : undefined,
            }
          : undefined,
      render: () => renderCommentsPanel(),
    },
    {
      id: "info",
      label: t("dock.info"),
      icon: <DockPanelIcon id="info" />,
      visible:
        dockChrome &&
        appSettings.showDifficultyInfo &&
        (active.notes.length > 0 || arrangingPanels),
      onToggleVisible: (visible) =>
        setAppSettings((s) => ({ ...s, showDifficultyInfo: visible })),
      cross: { horizontal: "measure", vertical: 15 * dockRem },
      length: { horizontal: "measure", vertical: "measure" },
      render: (orientation) => (
        <Suspense fallback={null}>
          <DifficultyInfo
            difficulty={active}
            timingPoints={activeTimingPoints}
            onFlashColumn={flashColumn}
            orientation={orientation}
            showEmpty={arrangingPanels}
          />
        </Suspense>
      ),
    },
    {
      id: "skillsets",
      label: t("dock.skillsets"),
      icon: <DockPanelIcon id="skillsets" />,
      visible: dockChrome && appSettings.showSkillsetGraph,
      onToggleVisible: (visible) =>
        setAppSettings((s) => ({
          ...s,
          showSkillsetGraph: visible,
          ...(visible ? { skillsetGraphCollapsed: false } : {}),
        })),
      cross: {
        horizontal: appSettings.skillsetGraphCollapsed
          ? SKILLSET_HORIZONTAL_HEIGHT.collapsed
          : SKILLSET_HORIZONTAL_HEIGHT.open,
        vertical: appSettings.skillsetGraphCollapsed
          ? SKILLSET_VERTICAL_WIDTH.collapsed
          : SKILLSET_VERTICAL_WIDTH.open,
      },
      length: { horizontal: "fill", vertical: "fill" },
      render: (_orientation, edge) => (
        <SkillsetGraph
          docked
          edge={edge}
          upscroll={appSettings.upscroll}
          open
          collapsed={appSettings.skillsetGraphCollapsed}
          onToggleCollapsed={toggleSkillsetGraphCollapsed}
          points={skillsetTimeline}
          duration={audio.duration}
          keyCount={active.keyCount}
          supported={msdSupportsKeyCount(active.keyCount)}
          onSeek={seekAudio}
          mode={appSettings.skillsetGraphMode}
          onModeChange={setSkillsetGraphMode}
          stars={starTimeline}
          swapHint={!appSettings.skillsetGraphSwapSeen}
        />
      ),
    },
    {
      id: "timeline",
      label: t("dock.timeline"),
      icon: <DockPanelIcon id="timeline" />,
      visible: dockChrome && appSettings.showBottomTimeline,
      onToggleVisible: (visible) =>
        setAppSettings((s) => ({ ...s, showBottomTimeline: visible })),
      cross: { horizontal: 96, vertical: 96 },
      length: { horizontal: "fill", vertical: "fill" },
      render: (_orientation, edge) => (
        <Suspense fallback={null}>
          {renderTimeline({ edge })}
        </Suspense>
      ),
    },
  ];

  if (packCreatorOpen) packCreatorEverOpenedRef.current = true;
  if (modal === "admin") adminEverOpenedRef.current = true;

  return (
    <div
      className={`relative h-full overflow-hidden bg-ink-900 ${phoneViewport ? "phone-app" : ""}`}
      onDragEnter={onDragEnter}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
    >
      <SessionIntro
        enabled={appSettings.introEnabled && !hasProject && !sharedSlug}
        ready={chunksReady}
        onCoveringChange={setIntroCovering}
      />
      {sceneEntering && (
        <div
          aria-hidden
          className="pointer-events-none fixed inset-0 z-[170] bg-ink-900/55"
        >
          <img
            src={`${import.meta.env.BASE_URL}logo.svg?v=1`}
            alt=""
            className="scene-logo-out absolute left-1/2 top-1/2 h-48 w-48 rounded-full"
          />
        </div>
      )}
      <div
        className={`flex h-full flex-col transition-[filter,opacity,transform] duration-500 ease-[var(--ease-emphasized)] ${
          sceneEntering && hasProject ? "editor-scene-in" : ""
        } ${
          exiting ? "pointer-events-none" : ""
        } ${
          modalAtmosphereActive && !appSettings.performanceMode
            ? "scale-[0.992] blur-[2px] opacity-75"
            : "transform-none filter-none opacity-100"
        }`}
      >
      {isDragging && (
        <div className="pointer-events-none absolute inset-0 z-50 grid place-items-center bg-ink-900/76 backdrop-blur-md">
          <div className="rounded-2xl border-2 border-dashed border-accent/70 bg-ink-800/82 px-12 py-10 text-center shadow-2xl backdrop-blur-xl">
            <MusicNoteIcon className="mx-auto mb-2 h-9 w-9 text-accent" />
            <p className="text-lg font-semibold text-slate-100">{t("drop.title")}</p>
            <p className="text-sm text-slate-400">{t("drop.formats")}</p>
          </div>
        </div>
      )}

      {importingMap && (
        <div className="loader-fade-in fixed inset-0 z-[55] flex flex-col items-center justify-center gap-8 bg-ink-900/80">
          <img
            // The round, transparent logo: logo.png is the square app icon,
            // whose background showed as a box behind the mark.
            src={`${import.meta.env.BASE_URL}logo.svg?v=1`}
            alt=""
            draggable={false}
            onDragStart={(e) => e.preventDefault()}
            className="loader-logo-pulse loader-content-in h-20 w-20 select-none rounded-full"
          />
          <div className="loader-content-in flex h-12 items-end gap-1.5">
            {[0, 1, 2, 3, 4, 5, 6].map((i) => (
              <span
                key={i}
                className="loader-bar h-full w-1.5 rounded-full bg-gradient-to-t from-accent-deep to-accent-soft"
                style={{ animationDelay: `${i * 120}ms` }}
              />
            ))}
          </div>
          <div className="loader-content-in flex w-64 flex-col items-center gap-2">
            <p className="text-sm font-medium tracking-wide text-slate-300">
              {t("app.loadingMap")}
            </p>
            <div
              className="h-1 w-full overflow-hidden rounded-full bg-white/10"
              role="progressbar"
              aria-valuenow={Math.round((importProgress?.ratio ?? 0) * 100)}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label={importProgress?.label ?? t("app.loadingMapLabel")}
            >
              <div
                className="h-full rounded-full bg-accent transition-[width] duration-200 ease-out"
                style={{
                  width: `${Math.round((importProgress?.ratio ?? 0) * 100)}%`,
                }}
              />
            </div>
            {/* Fixed-height line: labels change on every phase and a
                collapsing paragraph would shift the loader. */}
            <p className="h-4 w-full truncate text-center text-[11px] leading-4 text-slate-300/40">
              {importProgress?.label ?? ""}
            </p>
          </div>
        </div>
      )}

      {phoneViewport && renderHeader()}

      {phoneViewport ? (
        <Suspense fallback={null}>
        <div className="flex min-h-0 flex-1">
        <main className="flex min-w-0 flex-1 flex-col">
          {hasProject && phoneViewport && !playtest.active && !phoneFocus && <p className="phone-tool-hint shrink-0 py-1 text-center text-xs text-slate-400">{t(`mobile.${phoneTool}Hint`)}</p>}
          {centerView}
          {hasProject && phoneViewport && !playtest.active && <>
            {!phoneFocus && appSettings.showBottomTimeline && <PhoneTimeline waveform={waveform} duration={audio.duration} time={audio.currentTime} onSeek={seekAudio} onOpen={() => setPhonePanel("timeline")} />}
            <PhoneEditorDock tool={phoneTool} onTool={setPhoneTool} focus={phoneFocus} onFocus={() => setPhoneFocus(value => !value)} audio={audio} hasAudio={!!audioFile} view={view} onView={setView} timingPoints={activeTimingPoints} canEdit={canEdit} canUndo={canUndo} canRedo={canRedo} onUndo={undo} onRedo={redo} selectionCount={selectionRange?.count ?? 0} onSelection={() => phoneEditorRef.current?.openPanel("selection")} onTools={() => setPhoneMenuOpen(true)} onTimeline={() => setPhonePanel("timeline")} jumpOpen={jumpToTimeOpen} onJumpOpen={setJumpToTimeOpen} />
          </>}
        </main>
        </div>
        </Suspense>
      ) : (
        <DockFrame
          layout={hasProject ? appSettings.editorLayout : DEFAULT_DOCK_LAYOUT}
          panels={dockPanels}
          center={<Suspense fallback={null}>{centerView}</Suspense>}
          remPx={dockRem}
          arranging={arrangingPanels}
          onLayout={(editorLayout) => setAppSettings((s) => ({ ...s, editorLayout }))}
          onArrangeDone={() => setPanelsArranging(false)}
          onArrangeReset={() =>
            setAppSettings((s) => ({
              ...s,
              editorLayout: DEFAULT_DOCK_LAYOUT,
              editorCorners: DEFAULT_CORNER_LAYOUT,
            }))
          }
          canReset={
            !sameDockLayout(appSettings.editorLayout, DEFAULT_DOCK_LAYOUT) ||
            !sameCornerLayout(appSettings.editorCorners, DEFAULT_CORNER_LAYOUT)
          }
          corners={dockCorners}
        />
      )}

      </div>

      {phoneViewport && phonePanel && <Modal open title={phonePanel === "difficulties" ? t("diffSidebar.title") : phonePanel === "statistics" ? t("mobile.statistics") : t("mobile.timeline")} onClose={() => setPhonePanel(null)}>
        {phonePanel === "difficulties" ? <div className="phone-difficulty-browser h-[65dvh]">{phoneDifficultyBrowser}</div> : phonePanel === "statistics" ? <div className="phone-statistics flex flex-col gap-5">
          <MemoizedPPCounter embedded notes={active.notes} keyCount={active.keyCount} playbackRate={audio.playbackRate} onPlaybackRateChange={setAudioPlaybackRate} />
          <div className="phone-difficulty-browser h-[55dvh]">{phoneDifficultyBrowser}</div>
          <SkillsetGraph open collapsed={false} onToggleCollapsed={toggleSkillsetGraphCollapsed} points={skillsetTimeline} duration={audio.duration} keyCount={active.keyCount} supported={msdSupportsKeyCount(active.keyCount)} onSeek={seekAudio} mode={appSettings.skillsetGraphMode} onModeChange={setSkillsetGraphMode} stars={starTimeline} swapHint={!appSettings.skillsetGraphSwapSeen} />
        </div> : <div className="phone-full-timeline flex flex-col gap-5">
          <p className="text-sm text-slate-400">{t("mobile.timelineHelp")}</p>
          {fullTimeline}
          <div className="grid grid-cols-2 gap-2">
            <Button disabled={!canEdit} onClick={() => setPreviewPoint(audio.getCurrentTime())}>{t("mobile.previewHere")}</Button>
            <Button disabled={!canEdit} onClick={() => addBookmark(audio.getCurrentTime())}>{t("editor.bookmark")}</Button>
            <Button onClick={seekPreviousBookmark}>{t("timeline.previousBookmark")}</Button><Button onClick={seekNextBookmark}>{t("timeline.nextBookmark")}</Button>
            <Button onClick={() => setBookmarkLoopStart(audio.getCurrentTime())}>{t("mobile.loopStart")}</Button><Button onClick={() => setBookmarkLoopEnd(audio.getCurrentTime())}>{t("mobile.loopEnd")}</Button>
            <Button onClick={toggleBookmarkLoop}>{t("mobile.toggleLoop")}</Button><Button onClick={clearBookmarkLoop}>{t("mobile.clearLoop")}</Button>
            <Button disabled={!canEdit} onClick={() => setTrimStart(audio.getCurrentTime())}>{t("mobile.trimStart")}</Button><Button disabled={!canEdit} onClick={() => setTrimEnd(audio.getCurrentTime())}>{t("mobile.trimEnd")}</Button>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label={t("mobile.trimStartMs")}><NumberInput key={active.trimStartMs ?? 0} defaultValue={active.trimStartMs ?? 0} min={0} disabled={!canEdit} onBlur={e => { if (e.target.value.trim() && Number.isFinite(e.target.valueAsNumber)) setTrimStart(e.target.valueAsNumber); }} className="w-full" /></Field>
            <Field label={t("mobile.trimEndMs")}><NumberInput key={active.trimEndMs ?? audio.duration} defaultValue={active.trimEndMs ?? audio.duration} min={0} disabled={!canEdit} onBlur={e => { if (e.target.value.trim() && Number.isFinite(e.target.valueAsNumber)) setTrimEnd(e.target.valueAsNumber); }} className="w-full" /></Field>
            <Field label={t("mobile.fadeInMs")}><NumberInput key={active.fadeInMs ?? 0} defaultValue={active.fadeInMs ?? 0} min={0} disabled={!canEdit} onBlur={e => { if (e.target.value.trim() && Number.isFinite(e.target.valueAsNumber)) setFadeIn(e.target.valueAsNumber); }} className="w-full" /></Field>
            <Field label={t("mobile.fadeOutMs")}><NumberInput key={active.fadeOutMs ?? 0} defaultValue={active.fadeOutMs ?? 0} min={0} disabled={!canEdit} onBlur={e => { if (e.target.value.trim() && Number.isFinite(e.target.valueAsNumber)) setFadeOut(e.target.valueAsNumber); }} className="w-full" /></Field>
          </div>
          <Button disabled={!canEdit} onClick={resetTrimAndFades}>{t("mobile.resetTrim")}</Button>
        </div>}
      </Modal>}

      <Suspense fallback={null}>
      {modalMounted("newMap") && (
        <NewMapModal
          open={modal === "newMap"}
          onClose={close}
          onCreate={(audioSource) => handleNew(hasProjectContent, audioSource)}
          banner={osuPrompt}
        />
      )}
      {modalMounted("welcome") && (
        <WelcomeModal
          open={modal === "welcome"}
          onClose={close}
          accountsEnabled={featureFlags.cloud_accounts}
          onImportFromOsu={
            featureFlags.beatmap_import && import.meta.env.VITE_WORKER_URL
              ? importFromOsu
              : undefined
          }
          onNewMap={() => setModal("newMap")}
          onTryMaps={() => setModal("sampleMaps")}
          onImportSmPack={onImportSmPack}
          onPackCreator={() => {
            setModal(null);
            setPackCreatorOpen(true);
          }}
          onOpenLocalProject={(id) => void openLocalEntry(id)}
          preferOriginalMetadata={preferOriginalMetadata}
          onOpenCloudProject={(id) => void openCloudMap(id)}
        />
      )}
      {modalMounted("versionHistory") && (
        <VersionHistoryModal
          open={modal === "versionHistory"}
          onClose={close}
          storageKey={projectVaultKey}
          onRestore={handleRestoreSnapshot}
        />
      )}
      {modalMounted("backups") && (
        <BackupsModal
          open={modal === "backups"}
          onClose={close}
          projectId={localProjectId}
          projectOpen={hasProject}
          canEdit={canEdit}
          onBackupNow={() => backupRecovery("manual")}
          onRestoreBackup={restoreBackup}
          onRestoreUnsaved={restoreUnsavedWork}
        />
      )}
      {modalMounted("myProjects") && (
        <WelcomeModal
          projectsOnly
          open={modal === "myProjects"}
          onClose={close}
          accountsEnabled={featureFlags.cloud_accounts}
          onNewMap={() => setModal("newMap")}
          onTryMaps={() => setModal("sampleMaps")}
          onOpenLocalProject={(id) => void openLocalEntry(id)}
          preferOriginalMetadata={preferOriginalMetadata}
          onOpenCloudProject={(id) => void openCloudMap(id)}
        />
      )}
      {modalMounted("import") && (
        <ImportModal
          open={modal === "import"}
          onClose={close}
          banner={osuPrompt}
          onFile={(file) => {
            setModal(null);
            if (isSmFile(file)) void importSmFile(file);
            else if (isSingleChartFile(file)) void importQuaFile(file);
            else if (isOsuFile(file)) void openOsuFiles([file]);
            else void importMapFile(file);
          }}
          onFolder={
            "showDirectoryPicker" in window
              ? () => void onImportSmPack()
              : undefined
          }
          onImportFromOsu={
            featureFlags.beatmap_import && import.meta.env.VITE_WORKER_URL
              ? importFromOsu
              : undefined
          }
        />
      )}
      {packCreatorEverOpenedRef.current && (
        <Suspense fallback={null}>
          <PackCreator
            jpegQuality={
              appSettings.exportPngBackgroundsAsJpeg
                ? appSettings.exportJpegQuality
                : undefined
            }
            cascadeTag={appSettings.addCascadeTag}
            open={packCreatorOpen}
            onClose={() => setPackCreatorOpen(false)}
          />
        </Suspense>
      )}
      {modalMounted("sampleMaps") && (
        <SampleMapsModal
          open={modal === "sampleMaps"}
          onClose={close}
          onBack={() => setModal("welcome")}
          onSelect={loadSampleMap}
        />
      )}
      {modalMounted("presets") && (
        <PresetBrowserModal
          open={modal === "presets"}
          onClose={close}
          activeKeyCount={active.keyCount}
          onCopy={copyPresetToClipboard}
        />
      )}
      {modalMounted("publishPreset") && (
        <PublishPresetModal
          open={modal === "publishPreset"}
          onClose={close}
          pattern={publishPattern}
          keyCount={publishKeyCount}
        />
      )}
      {modalMounted("feedback") && (
        <FeedbackModal open={modal === "feedback"} onClose={close} />
      )}
      {modalMounted("mapSettings") && (
        <SettingsModal
          open={modal === "mapSettings"}
          onClose={close}
          meta={meta}
          onMeta={updateMeta}
          audio={audioFile}
          background={activeBg}
          bgScope={bgScope}
          onBgScope={setBgScope}
          onAudioFile={onAudioFile}
          onBackgroundFile={onBackgroundFile}
          onClearBackground={onClearBackground}
          video={activeVideo}
          videoOffsetMs={active.videoOffsetMs ?? 0}
          onVideoFile={onVideoFile}
          onClearVideo={onClearVideo}
          onVideoOffsetMs={onVideoOffsetMs}
          files={{ audio: audioFiles, backgrounds: bgFiles, samples: sampleFiles }}
          onUseSong={onUseSong}
          onUseBackground={onUseBackground}
          onRemoveFile={onRemoveFile}
          onImportOsz={(f) => void importArchive(f)}
          onImportOsuDiff={(f) => void openOsuFiles([f])}
          onImportSm={requestImportSm}
          onImportSmPack={onImportSmPack}
          activeDiff={active}
          onSmMeta={(sm) => patchDifficulty(active.id, { smMeta: sm })}
          onBeatmapId={(id) => patchDifficulty(active.id, { beatmapId: id })}
          difficulties={difficulties}
          onBatchApply={applyBatch}
          readOnly={!canEdit}
          live={liveEnabled}
        />
      )}
      {modalMounted("settings") && (
        <AppSettingsModal
          initialTab={settingsTab}
          socialEnabled={featureFlags.social}
          theme={appSettings.theme}
          onTheme={(theme) => setAppSettings((s) => ({ ...s, theme }))}
          showDifficultyInfo={appSettings.showDifficultyInfo}
          onShowDifficultyInfo={(v) => setAppSettings((s) => ({ ...s, showDifficultyInfo: v }))}
          onArrangePanels={
            hasProject && !phoneViewport
              ? () => {
                  close();
                  setPanelsArranging(true);
                }
              : undefined
          }
          onOpenProfile={
            authUser
              ? () => {
                  close();
                  navigateSocial({ view: "profile", name: authUser.handle ?? authUser.username, tab: "overview" });
                }
              : undefined
          }
          onAudioSetup={() => { pauseAudio(); setModal("audioSetup"); }}
          keyCount={active.keyCount}
          open={modal === "settings"}
          onClose={close}
          uiScale={appSettings.uiScale}
          onUiScale={(v) => setAppSettings((s) => ({ ...s, uiScale: v }))}
          altWheelAction={appSettings.altWheelAction}
          onAltWheelAction={(v) =>
            setAppSettings((s) => ({ ...s, altWheelAction: v }))
          }
          playfieldScale={appSettings.playfieldScale}
          onPlayfieldScale={(v) =>
            setAppSettings((s) => ({ ...s, playfieldScale: v }))
          }
          noteHeightScale={appSettings.noteHeightScale}
          onNoteHeightScale={(v) =>
            setAppSettings((s) => ({ ...s, noteHeightScale: v }))
          }
          longNoteBodyScale={appSettings.longNoteBodyScale}
          onLongNoteBodyScale={(v) =>
            setAppSettings((s) => ({ ...s, longNoteBodyScale: v }))
          }
          difficultyPanelOpen={appSettings.difficultyPanelOpen}
          onDifficultyPanelOpen={(v) =>
            setAppSettings((s) => ({ ...s, difficultyPanelOpen: v }))
          }
          showBottomTimeline={appSettings.showBottomTimeline}
          onShowBottomTimeline={(v) =>
            setAppSettings((s) => ({ ...s, showBottomTimeline: v }))
          }
          discordPresence={appSettings.discordPresence}
          onDiscordPresence={(v) =>
            setAppSettings((s) => ({ ...s, discordPresence: v }))
          }
          simplifyBottomTimeline={appSettings.simplifyBottomTimeline}
          onSimplifyBottomTimeline={(v) =>
            setAppSettings((s) => ({ ...s, simplifyBottomTimeline: v }))
          }
          showSkillsetGraph={appSettings.showSkillsetGraph}
          onShowSkillsetGraph={(v) =>
            // Switching the graph back on shows it in full, whatever state it
            // was minimised to before.
            setAppSettings((s) => ({
              ...s,
              showSkillsetGraph: v,
              ...(v ? { skillsetGraphCollapsed: false } : {}),
            }))
          }
          colourblindLanes={appSettings.colourblindLanes}
          onColourblindLanes={(v) =>
            setAppSettings((s) => ({ ...s, colourblindLanes: v }))
          }
          snapColouredNotes={appSettings.snapColouredNotes}
          onSnapColouredNotes={(v) =>
            setAppSettings((s) => ({ ...s, snapColouredNotes: v }))
          }
          moveNotesWithTiming={appSettings.moveNotesWithTiming}
          onMoveNotesWithTiming={(v) =>
            setAppSettings((s) => ({ ...s, moveNotesWithTiming: v }))
          }
          showMapOverview={appSettings.showMapOverview}
          onShowMapOverview={(v) =>
            setAppSettings((s) => ({ ...s, showMapOverview: v }))
          }
          showPpCounter={appSettings.showPpCounter}
          onShowPpCounter={(v) =>
            setAppSettings((s) => ({ ...s, showPpCounter: v }))
          }
          showReceptorsChip={appSettings.showReceptorsChip}
          onShowReceptorsChip={(v) =>
            setAppSettings((s) => ({ ...s, showReceptorsChip: v }))
          }
          showToolSwitcher={appSettings.showToolSwitcher}
          onShowToolSwitcher={(v) =>
            setAppSettings((s) => ({ ...s, showToolSwitcher: v }))
          }
          showPatternTools={appSettings.showPatternTools}
          onShowPatternTools={(v) =>
            setAppSettings((s) => ({ ...s, showPatternTools: v }))
          }
          hitsoundsEnabled={appSettings.hitsoundsEnabled}
          onHitsoundsEnabled={(v) =>
            setAppSettings((s) => ({ ...s, hitsoundsEnabled: v }))
          }
          hitsoundVolume={appSettings.hitsoundVolume}
          onHitsoundVolume={(v) =>
            setAppSettings((s) => ({ ...s, hitsoundVolume: v }))
          }
          masterVolume={appSettings.masterVolume}
          onMasterVolume={(v) =>
            setAppSettings((s) => ({ ...s, masterVolume: v }))
          }
          unfocusedVolume={appSettings.unfocusedVolume}
          onUnfocusedVolume={(v) =>
            setAppSettings((s) => ({ ...s, unfocusedVolume: v }))
          }
          musicVolume={audio.volume}
          onMusicVolume={setAudioVolume}
          dimBackground={appSettings.dimBackground}
          onDimBackground={(v) =>
            setAppSettings((s) => ({ ...s, dimBackground: v }))
          }
          backgroundBlur={appSettings.backgroundBlur}
          onBackgroundBlur={(v) =>
            setAppSettings((s) => ({ ...s, backgroundBlur: v }))
          }
          menuBackgroundMode={appSettings.menuBackgroundMode}
          onMenuBackgroundMode={(v) =>
            setAppSettings((s) => ({ ...s, menuBackgroundMode: v }))
          }
          menuBackground={menuBackground}
          menuBackgroundUrl={menuBackgroundUrl}
          menuBackgroundBusy={menuBackgroundBusy}
          menuBackgroundError={menuBackgroundError}
          onUploadMenuBackground={onUploadMenuBackground}
          onRemoveMenuBackground={onRemoveMenuBackground}
          smoothScrolling={appSettings.smoothScrolling}
          onSmoothScrolling={(v) =>
            setAppSettings((s) => ({ ...s, smoothScrolling: v }))
          }
          showWaveform={appSettings.showWaveform}
          onShowWaveform={(v) =>
            setAppSettings((s) => ({ ...s, showWaveform: v }))
          }
          waveformTransparency={appSettings.waveformTransparency}
          onWaveformTransparency={(v) =>
            setAppSettings((s) => ({ ...s, waveformTransparency: v }))
          }
          showTimingLines={appSettings.showTimingLines}
          onShowTimingLines={(v) =>
            setAppSettings((s) => ({ ...s, showTimingLines: v }))
          }
          upscroll={appSettings.upscroll}
          onUpscroll={(v) => setAppSettings((s) => ({ ...s, upscroll: v }))}
          svPreviewPlayback={appSettings.svPreviewPlayback}
          onSvPreviewPlayback={(v) =>
            setAppSettings((s) => ({ ...s, svPreviewPlayback: v }))
          }
          bpmAffectsScroll={appSettings.bpmAffectsScroll}
          onBpmAffectsScroll={(v) =>
            setAppSettings((s) => ({ ...s, bpmAffectsScroll: v }))
          }
          playtest={appSettings.playtest}
          onPlaytest={(v) => setAppSettings((s) => ({ ...s, playtest: v }))}
          onOpenHudEditor={hasProject && audioFile ? () => startPlaytest(0, { hudEditing: true }) : undefined}
          savedSkinNames={skinLibrary.map((saved) => saved.name)}
          shareUsageStats={appSettings.shareUsageStats !== false}
          onShareUsageStats={(v) =>
            setAppSettings((s) => ({ ...s, shareUsageStats: v }))
          }
          localAutosaveEnabled={appSettings.localAutosaveEnabled}
          onLocalAutosaveEnabled={(v) =>
            setAppSettings((s) => ({ ...s, localAutosaveEnabled: v }))
          }
          exportPngBackgroundsAsJpeg={appSettings.exportPngBackgroundsAsJpeg}
          onExportPngBackgroundsAsJpeg={(v) =>
            setAppSettings((s) => ({ ...s, exportPngBackgroundsAsJpeg: v }))
          }
          exportJpegQuality={appSettings.exportJpegQuality}
          onExportJpegQuality={(v) =>
            setAppSettings((s) => ({ ...s, exportJpegQuality: v }))
          }
          addCascadeTag={appSettings.addCascadeTag}
          onAddCascadeTag={(v) =>
            setAppSettings((s) => ({ ...s, addCascadeTag: v }))
          }
          offerMapCardAfterExport={appSettings.offerMapCardAfterExport}
          onOfferMapCardAfterExport={(v) =>
            setAppSettings((s) => ({ ...s, offerMapCardAfterExport: v }))
          }
          uiSoundsEnabled={appSettings.uiSoundsEnabled}
          onUiSoundsEnabled={(v) =>
            setAppSettings((s) => ({ ...s, uiSoundsEnabled: v }))
          }
          uiSoundVolume={appSettings.uiSoundVolume}
          onUiSoundVolume={(v) =>
            setAppSettings((s) => ({ ...s, uiSoundVolume: v }))
          }
          keepPitchWhenSlowed={appSettings.keepPitchWhenSlowed}
          onKeepPitchWhenSlowed={(v) =>
            setAppSettings((s) => ({ ...s, keepPitchWhenSlowed: v }))
          }
          editorKeybinds={editorKeybinds}
          onEditorKeybinds={(value) =>
            setAppSettings((s) => ({ ...s, editorKeybinds: value }))
          }
          customSnapDivisors={appSettings.customSnapDivisors}
          onCustomSnapDivisors={(value) =>
            setAppSettings((s) => ({
              ...s,
              customSnapDivisors: value,
              // An emptied custom list can't stay the active preset.
              snapPreset: s.snapPreset === "custom" && !value.length ? "common" : s.snapPreset,
            }))
          }
          accountSyncStatus={authUser ? accountSyncStatus : null}
          accountSyncError={accountSyncError}
          showMenuPlayers={appSettings.showMenuPlayers}
          onShowMenuPlayers={(v) =>
            setAppSettings((s) => ({ ...s, showMenuPlayers: v }))
          }
          hideStatus={appSettings.hideStatus}
          onHideStatus={(v) => setAppSettings((s) => ({ ...s, hideStatus: v }))}
          menuMusicEnabled={appSettings.menuMusicEnabled}
          onMenuMusicEnabled={(v) =>
            setAppSettings((s) => ({ ...s, menuMusicEnabled: v }))
          }
          logoSkinHitsounds={appSettings.logoSkinHitsounds}
          onLogoSkinHitsounds={(v) =>
            setAppSettings((s) => ({ ...s, logoSkinHitsounds: v }))
          }
          menuTipsEnabled={appSettings.menuTipsEnabled}
          onMenuTipsEnabled={(v) =>
            setAppSettings((s) => ({ ...s, menuTipsEnabled: v }))
          }
          introEnabled={appSettings.introEnabled}
          onIntroEnabled={(v) =>
            setAppSettings((s) => ({ ...s, introEnabled: v }))
          }
          shortcutNoticesEnabled={appSettings.shortcutNoticesEnabled}
          onShortcutNoticesEnabled={(v) => {
            setAppSettings((s) => ({ ...s, shortcutNoticesEnabled: v }));
            if (!v) setShortcutNotice(null);
          }}
          preferOriginalMetadata={appSettings.preferOriginalMetadata}
          onPreferOriginalMetadata={(v) =>
            setAppSettings((s) => ({ ...s, preferOriginalMetadata: v }))
          }
          holdConfirmMs={appSettings.holdConfirmMs}
          onHoldConfirmMs={(v) =>
            setAppSettings((s) => ({ ...s, holdConfirmMs: clampHoldConfirmMs(v) }))
          }
          parallaxStrength={appSettings.parallaxStrength}
          onParallaxStrength={(v) =>
            setAppSettings((s) => ({
              ...s,
              parallaxStrength: clampParallaxStrength(v),
            }))
          }
          performanceMode={appSettings.performanceMode}
          onPerformanceMode={(v) =>
            setAppSettings((s) => ({ ...s, performanceMode: v }))
          }
          osuListenerEnabled={appSettings.osuListenerEnabled}
          onOsuListenerEnabled={(v) =>
            setAppSettings((s) => ({ ...s, osuListenerEnabled: v }))
          }
        />
      )}
      {modalMounted("skin") && (
        <SkinModal
          open={modal === "skin"}
          onClose={close}
          skin={skin}
          hitsoundSource={hitsoundSkinSource}
          hitsoundSkin={hitsoundSkin}
          savedSkins={skinLibrary}
          cloudSkins={cloudSkins}
          cloudAvailable={!!authUser}
          cloudLoading={cloudSkinsLoading}
          activeKeyCount={active.keyCount}
          // The preview is the editor itself, read-only, so a skin looks in
          // the dialog exactly as it will on the playfield — same geometry,
          // same song, same playhead.
          preview={
            hasProject ? (
              <MemoizedManiaEditor
                mobile={phoneViewport}
                notes={active.notes}
                keyCount={active.keyCount}
                timingPoints={activeTimingPoints}
                previewTime={active.previewTime}
                view={editorView}
                getCurrentTime={getEditorCurrentTime}
                getVisualCurrentTime={getEditorVisualCurrentTime}
                isVisualSeekActive={isVisualSeekActive}
                isPlaying={audio.isPlaying}
                seekSignal={audio.seekSignal}
                backgroundUrl={activeBg?.url ?? null}
                backgroundKey={
                  activeBg ? `${activeBg.blob.size}:${activeBg.blob.type}` : null
                }
                videoUrl={null}
                dimBackground={appSettings.dimBackground}
                backgroundBlur={appSettings.backgroundBlur}
                skin={skin?.keymodes[active.keyCount] ?? null}
                skinStageArt={appSettings.skinStageArt}
                skinLaneCover={appSettings.skinLaneCover}
                // The dialog's stage is roughly a third the height of the real
                // one, and lane width does not shrink with it, so the editor's
                // own scale would fill the frame with two notes. This keeps the
                // proportions the playfield actually has.
                playfieldScale={SKIN_PREVIEW_SCALE}
                noteHeightScale={appSettings.noteHeightScale}
                longNoteBodyScale={appSettings.longNoteBodyScale}
                smoothScrolling={appSettings.smoothScrolling}
                showTimingLines={appSettings.showTimingLines}
                upscroll={appSettings.upscroll}
                svBpmScroll={appSettings.bpmAffectsScroll}
                zenMode
                onPlaceNote={noop}
                onDeleteNote={noop}
                onAddNotes={noop}
                onDeleteNotes={noop}
                onMoveNotes={noop}
                onView={noop}
                onSeek={noop}
                currentHitSound={0}
                currentSampleSet={0}
                onCurrentHitSound={noop}
                onCurrentSampleSet={noop}
                readOnly
                keyboardShortcuts={false}
                hideHints
                hideClipboard
              />
            ) : null
          }
          hitLight={appSettings.hitLight}
          onHitLight={(hitLight) => setAppSettings((s) => ({ ...s, hitLight }))}
          stageArt={appSettings.skinStageArt}
          onStageArt={(skinStageArt) => setAppSettings((s) => ({ ...s, skinStageArt }))}
          laneCover={appSettings.skinLaneCover}
          onLaneCover={(skinLaneCover) => setAppSettings((s) => ({ ...s, skinLaneCover }))}
          onApplyPreset={onApplyPresetSkin}
          onApplySavedSkin={onApplyLocalSkin}
          onSkinFile={onSkinFile}
          onDeleteSavedSkin={onDeleteLocalSkin}
          onUploadCloudSkin={onUploadCloudSkin}
          onDownloadCloudSkin={onDownloadCloudSkin}
          onDeleteCloudSkin={onDeleteCloudSkin}
          onClearSkin={onClearSkin}
          onUseDefaultHitsounds={onUseDefaultHitsounds}
          onUseVisualHitsounds={onUseVisualHitsounds}
          onUseSelectedHitsounds={onUseSelectedHitsounds}
          error={skinError}
        />
      )}
      {modalMounted("tools") && (
        <ToolsModal
          open={modal === "tools"}
          onClose={close}
          snapDivisor={view.snapDivisor}
          riceCount={active.notes.length - holds}
          holdCount={holds}
          lnTicks={lnTicks}
          onLnTicks={setLnTicks}
          onFullLong={applyFullLong}
          onFullRice={applyFullRice}
          selectionRice={selectionCounts.rice}
          selectionHolds={selectionCounts.holds}
          onSelectionLong={applySelectionLong}
          onSelectionRice={applySelectionRice}
          onShiftLnEnds={applyShiftLnEnds}
          onDropShortLns={applyDropShortLns}
          trimActive={cropInfo.trimActive}
          cropRemoveCount={cropInfo.remove}
          cropClampCount={cropInfo.clamp}
          onCropToBrackets={applyCropToBrackets}
          onMapCard={() => openMapCard()}
        />
      )}
      {modalMounted("mapCard") && (
        <MapCardModal
          open={modal === "mapCard"}
          onClose={close}
          meta={meta}
          difficulties={difficulties}
          activeId={active.id}
          sharedTimingPoints={timingPoints}
          bgFiles={bgFiles}
          projectId={cloudProjectId ?? localProjectId}
          start={mapCardStart}
        />
      )}
      {mapCardOffer && (
        <MapCardPrompt
          open={mapCardOffer.open}
          target={mapCardOffer.target}
          askAfterExport={appSettings.offerMapCardAfterExport}
          onAskAfterExport={(v) =>
            setAppSettings((s) => ({ ...s, offerMapCardAfterExport: v }))
          }
          onSkip={() => setMapCardOffer((offer) => offer && { ...offer, open: false })}
          onCreate={(preset) => {
            setMapCardOffer((offer) => offer && { ...offer, open: false });
            openMapCard(preset);
          }}
        />
      )}
      {autoTimeOpen && (
        <AutoTimePrompt
          open
          status={autoTimeStatus}
          ready={!!waveform?.buffer}
          fileName={audioFile?.name ?? null}
          result={autoTimeResult}
          onRun={runAutoTime}
          onDismiss={() => setAutoTimeOpen(false)}
        />
      )}
      {modalMounted("timing") && (
        <TimingModal
          open={modal === "timing"}
          onClose={close}
          metronomeVolume={outputVolume}
          timingPoints={activeTimingPoints}
          onTimingPoints={applyTimingPoints}
          isPlaying={audio.isPlaying}
          playbackRate={audio.playbackRate}
          getCurrentTime={getCurrentTime}
          onToggle={toggleAudio}
          onSetPlaybackRate={setAudioPlaybackRate}
          audioBuffer={waveform?.buffer ?? null}
          timeScale={activeRate}
          onShiftMarkers={shiftTimingMarkers}
          moveNotes={appSettings.moveNotesWithTiming}
          onMoveNotes={
            canEdit
              ? (v) => setAppSettings((s) => ({ ...s, moveNotesWithTiming: v }))
              : undefined
          }
          onSelectionChange={setTimingSelection}
          previewTime={active.previewTime}
          onPreviewTime={canEdit ? setPreviewPoint : undefined}
        />
      )}
      {modal === "history" && <HistoryModal open onClose={close} entries={historyEntries} current={historyCurrent} onJump={jumpHistory} readOnly={!canEdit} live={liveEnabled} />}
      {modal === "audioSetup" && <AudioSetupModal exclusive={exclusiveAudio} onExclusive={changeExclusiveAudio} offset={playtestSettings.audioOffsetMs} onOffset={audioOffsetMs => setAppSettings(s => ({ ...s, playtest: { ...s.playtest, audioOffsetMs } }))} onClose={close} />}
      {modalMounted("sv") && featureFlags.sv_tools && (
        <SvModal
          open={modal === "sv" && featureFlags.sv_tools}
          onClose={close}
          timingPoints={activeTimingPoints}
          onTimingPoints={(points) => {
            applyTimingPoints(points);
            void logAnalyticsEvent("sv_applied", authUserRef.current?.id).catch(
              () => {},
            );
          }}
          getCurrentTime={getCurrentTime}
          selectionRange={selectionRange}
          readOnly={!canEdit}
          bpmScroll={appSettings.bpmAffectsScroll}
          bookmarks={active.bookmarks}
          bookmarkLabels={active.bookmarkLabels}
        />
      )}
      {modalMounted("difficulty") && (
        <DifficultyModal
          open={modal === "difficulty"}
          onClose={close}
          difficulty={active}
          onDifficulty={(d) => patchDifficulty(active.id, d)}
        />
      )}
      <BackgroundScopeModal
        open={askBgScope}
        previewUrl={pendingBgName ? bgFiles[pendingBgName]?.url ?? null : null}
        onClose={() => {
          setAskBgScope(false);
          setPendingBgName(null);
        }}
        onChoose={(scope) => {
          setBgScope(scope);
          if (pendingBgName) {
            markStructural();
            announceAssetChange("changed the background");
            setDifficulties((prev) =>
              prev.map((d) =>
                scope === "mapset" || d.id === activeId
                  ? { ...d, backgroundFilename: pendingBgName }
                  : d,
              ),
            );
          }
          setPendingBgName(null);
          setAskBgScope(false);
        }}
      />

      <Modal
        open={pendingImport !== null}
        onClose={cancelPendingImport}
        title={t("app.importNewTitle")}
        footer={
          <>
            <Button onClick={cancelPendingImport} disabled={importingMap || exporting}>
              {t("common.cancel")}
            </Button>
            <Button
              onClick={confirmImportWithoutExport}
              disabled={importingMap || exporting}
            >
              {t("app.importDontSave")}
            </Button>
            <Button
              variant="accent"
              onClick={() => void confirmExportAndImport()}
              disabled={importingMap || exporting || !canExport}
            >
              {t("app.importExportFirst")}
            </Button>
          </>
        }
      >
        <div className="space-y-3 text-sm text-slate-300">
          <p>
            {t("app.importReplaceBefore")}{" "}
            <span className="font-medium text-slate-100">
              {pendingImport?.name}
            </span>
            {t("app.importReplaceAfter")}
          </p>
          <p className="text-xs text-slate-500">
            {t("app.importReplaceHint")}
          </p>
        </div>
      </Modal>

      <Modal
        open={pendingOsuDiffs !== null}
        onClose={() => setPendingOsuDiffs(null)}
        title={t("app.differentSong")}
        footer={
          <>
            <Button onClick={() => setPendingOsuDiffs(null)}>{t("common.cancel")}</Button>
            {pendingOsuDiffs?.length === 1 && (
              <Button onClick={openPendingOsuAsMap}>{t("app.openAsNewMap")}</Button>
            )}
            <Button
              variant="accent"
              onClick={() => void addOsuDifficulties(pendingOsuDiffs ?? [])}
            >
              {pendingOsuDiffs && pendingOsuDiffs.length > 1
                ? t("app.addAsDifficulties")
                : t("app.addAsDifficulty")}
            </Button>
          </>
        }
      >
        <div className="space-y-3 text-sm text-slate-300">
          <p>
            {pendingOsuDiffs && pendingOsuDiffs.length > 1
              ? t("app.otherSongMany")
              : t("app.otherSongOne")}
          </p>
          <div className="rounded-lg border border-white/10 bg-ink-700/40 px-3 py-2 text-xs">
            <p className="text-slate-400">
              {t("app.openLabel")}{" "}
              <span className="font-medium text-slate-100">
                {displaySong(meta, preferOriginalMetadata)}
              </span>
            </p>
            <p className="mt-1 text-slate-400">
              {t("app.fileLabel")}{" "}
              <span className="font-medium text-slate-100">
                {pendingOsuDiffs?.[0]
                  ? displaySong(pendingOsuDiffs[0].parsed.meta, preferOriginalMetadata)
                  : ""}
              </span>
            </p>
          </div>
          <p className="text-xs text-slate-500">
            {t("app.addingKeeps")}
          </p>
        </div>
      </Modal>

      <MapperNameModal
        open={mapperPrompt !== null}
        target={mapperPrompt?.target ?? ""}
        onClose={() => setMapperPrompt(null)}
        onConfirm={confirmMapperName}
        onLogin={authLogin}
      />

      <ExportValidationModal
        open={exportCheck !== null}
        result={exportCheck?.result ?? null}
        target={exportCheck?.target ?? ""}
        onClose={() => setExportCheck(null)}
        onProceed={() => {
          const run = exportCheck?.run;
          setExportCheck(null);
          run?.();
        }}
        onRemoveDuplicates={removeDuplicates}
      />

      {modalMounted("aimod") && (
        <AiModModal
          open={modal === "aimod"}
          onClose={close}
          report={aiModReport}
          activeDiffId={active.id}
          activeDiffName={active.name || "(unnamed)"}
          onRefresh={runAiModCheck}
          onJump={handleAiModJump}
          unsnappedCount={aiModUnsnapped}
          onResnap={() => setConfirmResnap(true)}
          canEdit={canEdit}
          fixProgress={fixProgress}
          resolvedFixes={resolvedFixes}
          onResolve={(issue, key, issues, anchor) => void resolveAiModFix(issue, key, issues, anchor)}
          onUndo={(key) => void undoAiModFix(key)}
        />
      )}

      {socialShownRoute && (
        <Suspense fallback={null}>
          <SocialOverlay
            open={socialRoute !== null}
            route={socialShownRoute}
            counts={socialCounts}
            refreshKey={socialRefreshKey}
            onNavigate={navigateSocial}
            onClose={closeSocial}
            onCountsChanged={refreshSocialCounts}
            onOpenPrivacy={() => {
              closeSocial();
              openSettings("Social");
            }}
            onOpenAccount={() => {
              closeSocial();
              openSettings("Account");
            }}
            onOpenCloudProject={(id) => {
              closeSocial();
              void openCloudMap(id);
            }}
            onOpenBeatmapset={
              featureFlags.beatmap_import && import.meta.env.VITE_WORKER_URL
                ? (setId) => {
                    closeSocial();
                    void importFromOsu(`https://osu.ppy.sh/beatmapsets/${setId}`).catch(
                      (error: unknown) => {
                        const problem = describeImportFailure(error, t("app.beatmapNotFound"), t);
                        setImportError(problem.message, problem.details);
                      },
                    );
                  }
                : undefined
            }
          />
        </Suspense>
      )}

      {adminEverOpenedRef.current && modalMounted("admin") && (
        <Suspense fallback={null}>
          <AdminPanel
            open={modal === "admin"}
            onClose={close}
            invisible={invisibleMode}
            onToggleInvisible={toggleInvisibleMode}
          />
        </Suspense>
      )}

      <LoginDialog />

      {modalMounted("account") && (
        <AccountPromptModal
          open={modal === "account"}
          reason={accountReason}
          hasMap={projectStarted && canEdit}
          collab={featureFlags.collab}
          onClose={close}
        />
      )}

      {modalMounted("share") && (
        <ShareModal
          open={modal === "share"}
          onClose={close}
          projectId={cloudProjectId}
          canPublish={
            !!authUser && (!cloudOwnerId || cloudOwnerId === authUser.id)
          }
          publicLink={
            publicMap
              ? { url: sharedMapUrl(publicMap.slug), updatedAt: publicMap.updatedAt }
              : null
          }
          onPublish={publishCurrentMap}
        />
      )}

      {modalMounted("packBrowser") && (
        <PackBrowserModal
          open={modal === "packBrowser"}
          onClose={close}
          onBack={() => {
            setScannedPackSongs([]);
            setPackError(null);
            setModal(null);
          }}
          songs={scannedPackSongs}
          onImport={importPackSong}
          error={packError}
          scanning={scanningPack}
        />
      )}
      </Suspense>

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        commands={paletteCommands}
      />

      <VolumeRings
        changeKey={volumeHudKey}
        values={{
          master: appSettings.masterVolume,
          music: audio.volume,
          effects: appSettings.hitsoundVolume,
        }}
        active={volumeTarget}
        onActive={selectVolumeMeter}
        onAdjust={adjustVolumeMeter}
        onHide={resetVolumeMeter}
      />

      {appSettings.shortcutNoticesEnabled && (
        <OnScreenDisplay notice={shortcutNotice} onHidden={hideShortcutNotice} anchor={osdAnchor} />
      )}

      {osuConnectedAt !== null && (
        <TimedNotification
          durationMs={3000}
          onDismiss={acknowledgeOsu}
          resetKey={osuConnectedAt}
          placement="top-center"
          progressClassName="bg-accent"
          className="fixed left-1/2 top-16 z-[60] flex items-center gap-2.5 border border-white/10 bg-ink-800/90 py-2 pb-3 pl-3 pr-4 text-sm text-slate-100 shadow-2xl backdrop-blur-2xl"
        >
          <span aria-hidden className="h-4 w-0.5 shrink-0 bg-accent" />
          {t("osu.connected")}
        </TimedNotification>
      )}

      {peerNotice && (
        <TimedNotification
          durationMs={3500}
          onDismiss={() => setPeerNotice(null)}
          resetKey={peerNotice.key}
          placement="top-center"
          progressClassName="bg-accent"
          className="fixed left-1/2 top-16 z-[60] flex items-center gap-2 rounded-full border border-white/10 bg-ink-800/90 py-1.5 pb-2.5 pl-1.5 pr-4 text-sm text-slate-100 shadow-2xl backdrop-blur-2xl"
        >
          <span className="grid h-7 w-7 place-items-center overflow-hidden rounded-full bg-ink-700/70 text-[10px] font-semibold">
            {peerNotice.avatar ? (
              <img
                src={peerNotice.avatar}
                alt=""
                className="h-full w-full object-cover"
              />
            ) : (
              <UserIcon className="h-4 w-4 text-slate-300" />
            )}
          </span>
          {peerNotice.text}
        </TimedNotification>
      )}

      <AppToasts
        acceptRecoveryOffer={acceptRecoveryOffer}
        applyDesktopUpdate={applyDesktopUpdate}
        applyPendingUpdate={applyPendingUpdate}
        audioFile={audioFile}
        cloudError={cloudError}
        cloudSaveStatus={cloudSaveStatus}
        desktopUpdate={desktopUpdate}
        dismissRecoveryOffer={dismissRecoveryOffer}
        exportIssues={exportIssues}
        exportProgress={exportProgress}
        exporting={exporting}
        feedbackInvite={{
          busy:
            !projectStarted ||
            modal !== null ||
            playtest.active ||
            audio.isPlaying ||
            importingMap ||
            exporting ||
            osuBusy ||
            recoveryBusy ||
            !!recoveryOffer ||
            !!mapCardOffer?.open ||
            !!exportCheck ||
            exitConfirm ||
            layoutEditing ||
            zenMode ||
            saveStatus === "saving" ||
            cloudSaveStatus === "saving",
          activity: difficulties,
          taskKey: feedbackTaskKey,
          troubled:
            saveStatus === "error" ||
            cloudSaveStatus === "error" ||
            !!cloudError ||
            !!importError ||
            !!recoveryOffer,
          userId: authUser?.id ?? null,
          onShare: () => setModal("feedback"),
        }}
        importError={importError}
        importErrorDetails={importProblem?.details ?? null}
        importNotice={importNotice}
        installEligible={
          projectStarted && modal === null && !playtest.active && !zenMode && !isStandalone()
        }
        needsSongHint={needsSongHint}
        pwaUpdateReady={pwaUpdateReady}
        recoveryBusy={recoveryBusy}
        recoveryOffer={recoveryOffer}
        retryCloudSave={() => void handleCloudSave()}
        retrySave={() => void handleSave()}
        saveErrorDetail={saveErrorDetail}
        saveStatus={saveStatus}
        setCloudError={setCloudError}
        setCloudSaveStatus={setCloudSaveStatus}
        setDesktopUpdate={setDesktopUpdate}
        setExportIssues={setExportIssues}
        setImportError={setImportError}
        setImportNotice={setImportNotice}
        setNeedsSongHint={setNeedsSongHint}
        setSaveStatus={setSaveStatus}
        updating={updating}
      />

      <InviteNotifications
        notices={invites}
        onJoin={joinInvite}
        onIgnore={ignoreInvite}
      />

      <Modal
        open={exitConfirm}
        onClose={() => setExitConfirm(false)}
        center
        title={t("exit.confirmTitle")}
        footer={
          <>
            <Button onClick={() => setExitConfirm(false)}>
              {t("common.cancel")}
            </Button>
            <Button
              variant="accent"
              onClick={() => {
                setExitConfirm(false);
                handleExitApp();
              }}
            >
              {t("exit.confirmButton")}
            </Button>
          </>
        }
      >
        <p className="text-sm text-slate-300">{t("exit.confirmBody")}</p>
      </Modal>

      <Modal
        open={showHomeConfirm}
        onClose={() => setShowHomeConfirm(false)}
        center
        title={t("home.confirmTitle")}
        footer={
          <>
            <Button onClick={() => setShowHomeConfirm(false)}>
              {t("common.cancel")}
            </Button>
            <Button
              variant="accent"
              onClick={() => {
                setShowHomeConfirm(false);
                document.body.classList.add('fade-out');
                // The page reloads, so the project is put somewhere durable
                // first: a local save when autosave is on, and the recovery
                // copy either way. Neither may hold the reload up for long.
                const autosave =
                  appSettings.localAutosaveEnabled && canEdit && projectStarted;
                void Promise.race([
                  Promise.all([
                    flushRecovery(),
                    autosave ? handleSave(true) : null,
                  ]),
                  new Promise((resolve) => setTimeout(resolve, 2000)),
                ]).finally(() => window.location.reload());
              }}
            >
              {t("home.returnButton")}
            </Button>
          </>
        }
      >
        <p className="text-sm text-slate-300">{t("home.confirmBody")}</p>
      </Modal>

      <HoldConfirmDialog
        open={pendingDeleteDiffIds !== null}
        title={
          pendingDeleteDiffIds && pendingDeleteDiffIds.length > 1
            ? t("app.deleteDiffsTitle")
            : t("app.deleteDiffTitle")
        }
        message={(() => {
          const ids = pendingDeleteDiffIds ?? [];
          if (ids.length > 1)
            return t("app.deleteDiffsBody", { count: ids.length });
          const d = difficulties.find((x) => x.id === ids[0]);
          const name = d?.name?.trim();
          return name ? t("app.deleteDiffBody", { name }) : t("app.deleteDiffBodyUnnamed");
        })()}
        onConfirm={() => {
          if (pendingDeleteDiffIds) deleteDifficulties(pendingDeleteDiffIds);
          setPendingDeleteDiffIds(null);
        }}
        onCancel={() => setPendingDeleteDiffIds(null)}
      />

      <ExternalEditModal
        open={externalEdit !== null}
        difficultyName={externalEdit?.name ?? ""}
        path={externalEdit?.path ?? ""}
        busy={externalEditBusy}
        error={externalEditError}
        onOpenEditor={() => void showExternalFile(false)}
        onShowInFolder={() => void showExternalFile(true)}
        onApply={() => void applyExternalEdit()}
        onCancel={discardExternalEdit}
      />

      <HoldConfirmDialog
        open={duplicateCloudMatches !== null}
        title={t("app.duplicateCloudTitle")}
        message={(() => {
          const match = duplicateCloudMatches?.[0];
          if (!match) return null;
          const title = match.title.trim() || t("app.unnamed");
          const others = (duplicateCloudMatches?.length ?? 1) - 1;
          return (
            <>
              <p>
                {match.id_match
                  ? t("app.duplicateCloudBodyId", { title })
                  : t("app.duplicateCloudBodyTitle", { title })}
              </p>
              {others > 0 && (
                <p className="mt-2 text-slate-400">
                  {t("app.duplicateCloudOthers", { count: others })}
                </p>
              )}
            </>
          );
        })()}
        confirmLabel={t("app.holdToOverwrite")}
        onConfirm={() => {
          const match = duplicateCloudMatches?.[0];
          setDuplicateCloudMatches(null);
          if (match) void handleCloudSave({ overwriteId: match.id });
        }}
        onCancel={() => setDuplicateCloudMatches(null)}
        secondaryLabel={t("app.duplicateCloudSaveNew")}
        onSecondary={() => {
          setDuplicateCloudMatches(null);
          void handleCloudSave({ asNewMap: true });
        }}
      />

      <HoldConfirmDialog
        open={confirmResnap}
        title={t("app.resnapTitle")}
        message={t("app.resnapBody", { count: aiModUnsnapped, name: active.name || t("app.unnamed") })}
        confirmLabel={t("app.holdToResnap")}
        onConfirm={handleResnap}
        onCancel={() => setConfirmResnap(false)}
      />

      {exitOutro && (
        <ExitOutro from={exitOutro.from} reduced={exitOutro.reduced} music={menuMusic} />
      )}
    </div>
  );
}
