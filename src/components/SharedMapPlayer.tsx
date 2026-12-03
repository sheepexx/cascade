import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { ManiaEditor } from "./ManiaEditor";
import { PlaytestOverlay } from "./PlaytestOverlay";
import { useHitsounds } from "../hooks/useHitsounds";
import type { HeldKeysStore } from "../hooks/usePlaytestInput";
import { effectiveAudioPower } from "../lib/audioAtmosphere";
import type { AudioSeekSignal } from "../lib/audioSeek";
import { planAutoplay } from "../lib/autoplay";
import { barlineTimes } from "../lib/barlines";
import { useT } from "../lib/i18n";
import { createPlaybackClock } from "../lib/playbackClock";
import { PLAYHEAD_FROM_EDGE } from "../lib/playfieldGeometry";
import { createPlaytestEngine, type PlaytestEngine } from "../lib/playtestEngine";
import { maniaJudgementWindows, maniaReleaseWindows } from "../lib/playtestJudgements";
import { createPlaytestScoreStore } from "../lib/playtestScoreStore";
import { previewStartMs } from "../lib/sharedMapPreview";
import {
  TAP_KEY_DOWN_MS,
  clockText,
  firstEventFrom,
  keyDownTimes,
  noteDensity,
} from "../lib/sharedMapPlayer";
import { healthRules } from "../lib/skin/health";
import { hasSv } from "../lib/sv";
import {
  DEFAULT_APP_SETTINGS,
  DEFAULT_HUMANIZE,
  type Difficulty,
  type LoadedSkin,
  type ManiaKeymodeSkin,
  type ManiaNote,
  type PlaytestSettings,
  type TimingPoint,
} from "../types";

/** osu!'s autoplay never misses or drifts: every press lands on the note. */
const PERFECT_AUTOPLAY = { ...DEFAULT_HUMANIZE, enabled: false };
/** Without a song the run still plays, ending this long after its last note. */
const SILENT_TAIL_MS = 2000;
const DENSITY_BINS = 160;
const ARROW_SEEK_MS = 5000;
const OSU_HUD = { combo: true, judgement: true, score: true, health: true };

/** The playtest HUD trimmed to what osu!'s autoplay shows: combo, judgement, accuracy. */
const HUD: PlaytestSettings = {
  ...DEFAULT_APP_SETTINGS.playtest,
  showHitError: false,
  showErrorBar: false,
  showCounts: false,
  showKeys: false,
  showNpsGraph: false,
  showRunStats: false,
};

const NO_KEYS: HeldKeysStore = {
  subscribe: () => () => {},
  getSnapshot: () => EMPTY_SET,
};
const EMPTY_SET: ReadonlySet<string> = new Set();
const noop = () => {};

function clampRate(rate: number | undefined): number {
  return Number.isFinite(rate) && (rate ?? 0) > 0 ? Math.max(0.1, Math.min(4, rate as number)) : 1;
}

/**
 * A map on its public page, played the way osu!'s autoplay plays it: the
 * playtest's own playfield, judging and HUD, pressed perfectly by autoplay,
 * over the full song with a seek bar across the whole map. No background or
 * video, just the playfield.
 */
export function SharedMapPlayer({
  difficulty,
  timingPoints,
  audioUrl,
  scrollSpeed,
  skin,
  keymode,
  volume,
  hitsounds,
}: {
  difficulty: Difficulty;
  timingPoints: TimingPoint[];
  audioUrl: string | null;
  /** osu!mania scroll speed. */
  scrollSpeed: number;
  /** The chosen skin, or null for Cascade's own look. */
  skin: LoadedSkin | null;
  /** That skin's layout for this difficulty's key count. */
  keymode: ManiaKeymodeSkin | null;
  /** 0 to 1, for the song and hitsounds. */
  volume: number;
  hitsounds: boolean;
}) {
  const t = useT();
  const { notes, keyCount } = difficulty;
  const rate = clampRate(difficulty.audioRate);
  const startMs = useMemo(() => previewStartMs(notes, difficulty.previewTime), [notes, difficulty.previewTime]);

  const windows = useMemo(() => maniaJudgementWindows(difficulty.overallDifficulty, 1), [difficulty.overallDifficulty]);
  const releaseWindows = useMemo(
    () => maniaReleaseWindows(difficulty.overallDifficulty, 1),
    [difficulty.overallDifficulty],
  );
  const plan = useMemo(
    () => planAutoplay(notes, { humanize: PERFECT_AUTOPLAY, windows, releaseWindows, rate: 1, keyCount }),
    [notes, windows, releaseWindows, keyCount],
  );
  const noteById = useMemo(() => new Map(notes.map((note) => [note.id, note])), [notes]);
  const keyDown = useMemo(() => keyDownTimes(notes), [notes]);
  const lastNoteEnd = useMemo(
    () => notes.reduce((end, note) => Math.max(end, note.endTime ?? note.startTime), 0),
    [notes],
  );
  const barlines = useMemo(
    () => (keymode ? barlineTimes(timingPoints, notes) : undefined),
    [keymode, timingPoints, notes],
  );
  const svPreview = useMemo(() => hasSv(timingPoints, { bpmScroll: false }), [timingPoints]);

  // The run: judging and score live outside React state, as in a playtest.
  const [store] = useState(createPlaytestScoreStore);
  const engineRef = useRef<PlaytestEngine | null>(null);
  const runFromRef = useRef(startMs);
  const cursorRef = useRef(0);
  /** Per column, the map time its key is let go at. */
  const litUntilRef = useRef<number[]>([]);
  const timeRef = useRef(startMs);

  const engineView = useMemo(
    () => ({
      hidden: { current: { has: (id: string) => engineRef.current?.hidden.has(id) ?? false } },
      holding: { current: { has: (id: string) => engineRef.current?.holding.has(id) ?? false } },
      dropped: { current: { has: (id: string) => engineRef.current?.dropped.has(id) ?? false } },
      pressed: { current: { has: (column: number) => (litUntilRef.current[column] ?? -Infinity) > timeRef.current } },
    }),
    [],
  );

  const resetRun = useCallback(
    (from: number) => {
      engineRef.current = createPlaytestEngine({ notes, keyCount, windows, startTime: from });
      store.reset(
        from,
        healthRules(
          notes.filter((note) => note.startTime >= from),
          difficulty.hpDrainRate,
        ),
      );
      runFromRef.current = from;
      cursorRef.current = firstEventFrom(plan.events, from);
      litUntilRef.current = new Array<number>(keyCount).fill(-Infinity);
    },
    [notes, keyCount, windows, store, difficulty.hpDrainRate, plan],
  );

  // The clock: the song's position, smoothed between its coarse updates.
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [clock] = useState(createPlaybackClock);
  const playingRef = useRef(false);
  const [playing, setPlaying] = useState(false);
  const positionRef = useRef(startMs);
  const silentRef = useRef<{ wall: number; from: number } | null>(null);
  const frameRef = useRef({ now: -1, time: startMs });
  const [audioDuration, setAudioDuration] = useState(0);
  const [audioFailed, setAudioFailed] = useState(false);
  const durationMs = audioUrl && !audioFailed ? audioDuration : lastNoteEnd + SILENT_TAIL_MS;
  const durationRef = useRef(durationMs);
  durationRef.current = durationMs;
  const [seekSignal, setSeekSignal] = useState<AudioSeekSignal>({
    revision: 0,
    transition: "instant",
    targetTime: startMs,
  });

  const mapTime = useCallback(
    (frameNow?: number): number => {
      if (!playingRef.current) return positionRef.current;
      const now = frameNow ?? performance.now();
      if (frameRef.current.now === now) return frameRef.current.time;
      const audio = audioRef.current;
      const silent = silentRef.current;
      const time = silent
        ? silent.from + (now - silent.wall)
        : audio
          ? (clock.read(audio.currentTime, audio.playbackRate || rate, now) * 1000) / rate
          : positionRef.current;
      frameRef.current = { now, time };
      timeRef.current = time;
      return time;
    },
    [clock, rate],
  );
  const getVisualTime = useCallback((frameNow?: number) => mapTime(frameNow), [mapTime]);
  const getTime = useCallback(() => mapTime(), [mapTime]);

  const stop = useCallback(
    (at: number) => {
      positionRef.current = at;
      timeRef.current = at;
      playingRef.current = false;
      silentRef.current = null;
      setPlaying(false);
    },
    [],
  );

  const seek = useCallback(
    (ms: number) => {
      const end = durationRef.current;
      const target = Math.max(0, end > 0 ? Math.min(ms, end) : ms);
      positionRef.current = target;
      timeRef.current = target;
      const audio = audioRef.current;
      if (audio && !silentRef.current) audio.currentTime = (target * rate) / 1000;
      if (silentRef.current) silentRef.current = { wall: performance.now(), from: target };
      clock.reset();
      frameRef.current = { now: -1, time: target };
      resetRun(target);
      setSeekSignal((prev) => ({ revision: prev.revision + 1, transition: "instant", targetTime: target }));
    },
    [clock, rate, resetRun],
  );

  const play = useCallback(() => {
    if (playingRef.current) return;
    const end = durationRef.current;
    if (end > 0 && positionRef.current >= end - 50) seek(0);
    const from = positionRef.current;
    clock.reset();
    frameRef.current = { now: -1, time: from };
    playingRef.current = true;
    setPlaying(true);
    const audio = audioRef.current;
    if (audio && audioUrl && !audioFailed) {
      silentRef.current = null;
      audio.currentTime = (from * rate) / 1000;
      void audio.play().catch(() => {
        if (audioRef.current === audio) stop(from);
      });
    } else {
      silentRef.current = { wall: performance.now(), from };
    }
  }, [audioFailed, audioUrl, clock, rate, seek, stop]);

  const pause = useCallback(() => {
    if (!playingRef.current) return;
    const at = mapTime();
    audioRef.current?.pause();
    stop(at);
  }, [mapTime, stop]);

  const toggle = useCallback(() => (playingRef.current ? pause() : play()), [pause, play]);

  // A new difficulty or song starts over, paused at its preview point.
  useEffect(() => {
    audioRef.current?.pause();
    playingRef.current = false;
    silentRef.current = null;
    setPlaying(false);
    positionRef.current = startMs;
    timeRef.current = startMs;
    frameRef.current = { now: -1, time: startMs };
    resetRun(startMs);
    setSeekSignal((prev) => ({ revision: prev.revision + 1, transition: "instant", targetTime: startMs }));
  }, [resetRun, startMs, audioUrl]);

  useEffect(() => {
    setAudioDuration(0);
    setAudioFailed(false);
    if (!audioUrl) return;
    const audio = new Audio();
    audio.preload = "metadata";
    audio.preservesPitch = difficulty.preservePitch ?? false;
    audio.defaultPlaybackRate = rate;
    audio.playbackRate = rate;
    audioRef.current = audio;
    const onMeta = () => {
      if (Number.isFinite(audio.duration)) setAudioDuration((audio.duration * 1000) / rate);
      audio.currentTime = (positionRef.current * rate) / 1000;
    };
    const onEnded = () => stop(durationRef.current);
    const onError = () => {
      setAudioFailed(true);
      if (playingRef.current) stop(positionRef.current);
    };
    const resync = () => clock.reset();
    audio.addEventListener("loadedmetadata", onMeta);
    audio.addEventListener("ended", onEnded);
    audio.addEventListener("error", onError);
    audio.addEventListener("playing", resync);
    audio.addEventListener("seeked", resync);
    audio.src = audioUrl;
    return () => {
      audio.pause();
      audio.removeEventListener("loadedmetadata", onMeta);
      audio.removeEventListener("ended", onEnded);
      audio.removeEventListener("error", onError);
      audio.removeEventListener("playing", resync);
      audio.removeEventListener("seeked", resync);
      audio.removeAttribute("src");
      audio.load();
      if (audioRef.current === audio) audioRef.current = null;
    };
  }, [audioUrl, rate, difficulty.preservePitch, clock, stop]);

  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = effectiveAudioPower(volume, false);
  }, [volume, audioUrl]);

  const { playNote } = useHitsounds(
    getTime,
    false,
    notes,
    timingPoints,
    volume * 0.9,
    hitsounds && volume > 0,
    false,
    skin?.hitsounds ?? null,
    true,
  );

  // Autoplay presses its keys as the song reaches each note, every frame.
  const live = { plan, noteById, keyDown, playNote, mapTime, store };
  const liveRef = useRef(live);
  liveRef.current = live;
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    const tick = (frameNow: number) => {
      raf = requestAnimationFrame(tick);
      const { plan: current, noteById: byId, keyDown: down, playNote: sound, mapTime: now, store: score } = liveRef.current;
      const engine = engineRef.current;
      if (!engine) return;
      const time = now(frameNow);
      const events = current.events;
      while (cursorRef.current < events.length && events[cursorRef.current].atMs <= time) {
        const event = events[cursorRef.current++];
        const note = byId.get(event.noteId);
        if (!note || note.startTime < runFromRef.current) continue;
        if (event.action === "press") {
          score.apply(engine.press(event.column, event.atMs, event.noteId));
          litUntilRef.current[event.column] = event.atMs + (down.get(note.id) ?? TAP_KEY_DOWN_MS);
          sound(note);
        } else {
          score.apply(engine.release(event.column, event.atMs, event.noteId));
          litUntilRef.current[event.column] = event.atMs;
        }
      }
      score.apply(engine.update(time));
      if (silentRef.current && time >= durationRef.current) stop(durationRef.current);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, stop]);

  const playfieldBoundsRef = useRef<{ left: number; width: number; hitY: number; height: number } | null>(null);
  const osuLayout = keymode !== null;
  const upscroll = osuLayout && keymode.assets.config.upsideDown === true;
  const view = useMemo(() => ({ scrollSpeed, snapDivisor: 4 as const }), [scrollSpeed]);

  const onKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget) return;
    if (e.key === " " || e.key === "k") {
      e.preventDefault();
      toggle();
    } else if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      seek(mapTime() + (e.key === "ArrowRight" ? ARROW_SEEK_MS : -ARROW_SEEK_MS));
    }
  };

  return (
    <div className="w-full">
      <div
        tabIndex={0}
        onKeyDown={onKeyDown}
        onClick={toggle}
        aria-label={playing ? t("shared.pause") : t("shared.play")}
        role="button"
        className="relative aspect-[4/5] w-full cursor-pointer overflow-hidden rounded-xl border border-white/10 bg-black outline-none focus-visible:ring-2 focus-visible:ring-accent/70 sm:aspect-video"
      >
        <ManiaEditor
          notes={notes}
          keyCount={keyCount}
          timingPoints={timingPoints}
          previewTime={difficulty.previewTime}
          view={view}
          getCurrentTime={getTime}
          getVisualCurrentTime={getVisualTime}
          isVisualSeekActive={() => false}
          isPlaying={playing}
          seekSignal={seekSignal}
          backgroundUrl={null}
          videoUrl={null}
          dimBackground={100}
          skin={keymode}
          skinStageArt
          skinLaneCover
          osuLayout={osuLayout}
          osuScale={1}
          playtestScore={store}
          osuHud={OSU_HUD}
          barlines={barlines}
          playfieldScale={DEFAULT_APP_SETTINGS.playtest.zoom}
          noteHeightScale={DEFAULT_APP_SETTINGS.noteHeightScale}
          longNoteBodyScale={DEFAULT_APP_SETTINGS.longNoteBodyScale}
          smoothScrolling
          showTimingLines={false}
          upscroll={upscroll}
          svPreview={svPreview}
          svBpmScroll={false}
          zenMode
          readOnly
          playtestMode
          keyboardShortcuts={false}
          hideHints
          hideClipboard
          heldLnIdsRef={engineView.holding}
          consumedIdsRef={engineView.hidden}
          droppedIdsRef={engineView.dropped}
          pressedColumnsRef={engineView.pressed}
          playfieldBoundsRef={playfieldBoundsRef}
          hitPosition={0}
          hitLight
          missWindowMs={windows.hit50}
          songEndMs={durationMs > 0 ? durationMs : undefined}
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
        />
        {!osuLayout && (
          <PlaytestOverlay
            store={store}
            ended={false}
            paused={false}
            countdownEndsAt={null}
            settings={HUD}
            savedSkinNames={[]}
            hitLight
            onHitLight={noop}
            windows={windows}
            getCurrentTime={getTime}
            hitLineFromEdge={PLAYHEAD_FROM_EDGE}
            upscroll={false}
            skin={null}
            keyCount={keyCount}
            heldKeys={NO_KEYS}
            onContinue={noop}
            onRetry={noop}
            onReturn={noop}
            onPatch={noop}
            playfieldBoundsRef={playfieldBoundsRef}
            npsGraph={null}
            runStats={null}
          />
        )}
        {!playing && (
          <div className="pointer-events-none absolute inset-0 z-40 grid place-items-center">
            <span className="grid h-16 w-16 place-items-center rounded-full bg-black/55 text-white shadow-lg ring-1 ring-white/15 backdrop-blur">
              <PlayIcon className="ml-1 h-7 w-7" />
            </span>
          </div>
        )}
      </div>
      <SeekBar
        notes={notes}
        durationMs={durationMs}
        playing={playing}
        getTime={getTime}
        onToggle={toggle}
        onSeek={seek}
        onScrubStart={() => {
          const was = playingRef.current;
          if (was) pause();
          return was;
        }}
        onScrubEnd={(resume) => {
          if (resume) play();
        }}
        playLabel={t("shared.play")}
        pauseLabel={t("shared.pause")}
        seekLabel={t("nowPlaying.seek")}
      />
    </div>
  );
}

function PlayIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden className={className}>
      <path d="M6 4.2v11.6a.8.8 0 0 0 1.2.7l9.3-5.8a.8.8 0 0 0 0-1.4L7.2 3.5A.8.8 0 0 0 6 4.2Z" />
    </svg>
  );
}

function PauseIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden className={className}>
      <rect x="5" y="4" width="3.5" height="12" rx="1" />
      <rect x="11.5" y="4" width="3.5" height="12" rx="1" />
    </svg>
  );
}

/**
 * Play and pause beside a bar across the whole song, over the map's note
 * density so busy and quiet stretches can be found. Dragging moves the
 * playfield with it; the position is written straight to the DOM each frame.
 */
function SeekBar({
  notes,
  durationMs,
  playing,
  getTime,
  onToggle,
  onSeek,
  onScrubStart,
  onScrubEnd,
  playLabel,
  pauseLabel,
  seekLabel,
}: {
  notes: readonly ManiaNote[];
  durationMs: number;
  playing: boolean;
  getTime: () => number;
  onToggle: () => void;
  onSeek: (ms: number) => void;
  /** Called as a drag starts; returns whether playback should resume after. */
  onScrubStart: () => boolean;
  onScrubEnd: (resume: boolean) => void;
  playLabel: string;
  pauseLabel: string;
  seekLabel: string;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const fillRef = useRef<HTMLDivElement>(null);
  const handleRef = useRef<HTMLDivElement>(null);
  const elapsedRef = useRef<HTMLSpanElement>(null);
  const dragRef = useRef<{ resume: boolean } | null>(null);
  const density = useMemo(() => noteDensity(notes, durationMs, DENSITY_BINS), [notes, durationMs]);
  const live = useRef({ getTime, durationMs });
  live.current = { getTime, durationMs };

  useEffect(() => {
    let raf = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const { getTime: now, durationMs: total } = live.current;
      const at = now();
      const pct = total > 0 ? Math.max(0, Math.min(1, at / total)) * 100 : 0;
      if (fillRef.current) fillRef.current.style.width = `${pct}%`;
      if (handleRef.current) handleRef.current.style.left = `${pct}%`;
      if (elapsedRef.current) elapsedRef.current.textContent = clockText(at);
      trackRef.current?.setAttribute("aria-valuenow", String(Math.round(at / 1000)));
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  const timeAt = (clientX: number): number => {
    const track = trackRef.current;
    if (!track || durationMs <= 0) return 0;
    const box = track.getBoundingClientRect();
    return Math.max(0, Math.min(1, (clientX - box.left) / Math.max(1, box.width))) * durationMs;
  };

  const down = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (durationMs <= 0 || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { resume: onScrubStart() };
    onSeek(timeAt(e.clientX));
  };
  const move = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (dragRef.current) onSeek(timeAt(e.clientX));
  };
  const up = (e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    dragRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    onScrubEnd(drag.resume);
  };
  const key = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const step = e.key === "ArrowRight" ? ARROW_SEEK_MS : e.key === "ArrowLeft" ? -ARROW_SEEK_MS : 0;
    if (e.key === "Home" || e.key === "End") {
      e.preventDefault();
      onSeek(e.key === "Home" ? 0 : durationMs);
    } else if (step) {
      e.preventDefault();
      onSeek(getTime() + step);
    }
  };

  return (
    <div className="mt-3 flex items-center gap-3">
      <button
        type="button"
        onClick={onToggle}
        aria-label={playing ? pauseLabel : playLabel}
        title={playing ? pauseLabel : playLabel}
        className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-accent text-white shadow transition hover:bg-accent-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/70"
      >
        {playing ? <PauseIcon className="h-4 w-4" /> : <PlayIcon className="ml-0.5 h-4 w-4" />}
      </button>
      <span ref={elapsedRef} className="w-10 shrink-0 text-right text-xs tabular-nums text-slate-300">
        0:00
      </span>
      <div
        ref={trackRef}
        role="slider"
        tabIndex={0}
        aria-label={seekLabel}
        aria-valuemin={0}
        aria-valuemax={Math.round(durationMs / 1000)}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onKeyDown={key}
        className="group relative h-9 min-w-0 flex-1 cursor-pointer touch-none rounded-md outline-none focus-visible:ring-2 focus-visible:ring-accent/70"
      >
        <div className="pointer-events-none absolute inset-x-0 bottom-1/2 flex h-6 items-end gap-px" aria-hidden>
          {density.map((value, i) => (
            <div
              key={i}
              className="min-w-0 flex-1 rounded-t-[1px] bg-white/15"
              style={{ height: `${Math.max(4, value * 100)}%` }}
            />
          ))}
        </div>
        <div className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 overflow-hidden rounded-full bg-white/10">
          <div ref={fillRef} className="h-full w-0 rounded-full bg-accent" />
        </div>
        <div
          ref={handleRef}
          className="pointer-events-none absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow"
          style={{ left: 0 }}
        />
      </div>
      <span className="w-10 shrink-0 text-xs tabular-nums text-slate-500">{clockText(durationMs)}</span>
    </div>
  );
}
