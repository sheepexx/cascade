import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "../lib/auth";
import { useT } from "../lib/i18n";
import { SharedMapPlayer } from "./SharedMapPlayer";
import { cardChips, formatLength } from "../lib/shareCard";
import { computeStarRating, starColor, starTextOn } from "../lib/starRating";
import { resolveSharedAudioUrl } from "../lib/sharedMapAudio";
import {
  SHARE_MAX_SCROLL_SPEED,
  SHARE_MIN_SCROLL_SPEED,
  readSharePlayer,
  writeSharePlayer,
  type SharePlayerSettings,
} from "../lib/sharedMapPlayer";
import { PRESET_SKINS } from "../lib/presetSkins";
import {
  countSharedView,
  loadSharedMap,
  requestSharedMapAccess,
  type SharedMap,
} from "../lib/sharedMap";
import type { LoadedFile, LoadedSkin, ManiaKeymodeSkin } from "../types";
import { Dropdown } from "./ui/Dropdown";
import { Slider } from "./ui/Controls";

async function fetchAsset(
  url: string | null,
  name: string,
): Promise<LoadedFile | null> {
  if (!url) return null;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    return { name, url, blob };
  } catch {
    return null;
  }
}

type PageSkin = {
  fileName: string;
  skin: LoadedSkin;
  keymode: (keys: number) => ManiaKeymodeSkin;
};

/** Loads the bundled skin picked on the page; null is Cascade's own look. */
function usePageSkin(fileName: string): { skin: PageSkin | null; loading: boolean; failed: boolean } {
  const [skin, setSkin] = useState<PageSkin | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const current = useRef<PageSkin | null>(null);

  useEffect(() => {
    const replace = (next: PageSkin | null) => {
      const old = current.current;
      current.current = next;
      setSkin(next);
      if (old && old !== next) old.skin.dispose();
    };
    setFailed(false);
    const preset = PRESET_SKINS.find((p) => p.fileName === fileName);
    if (!preset) {
      setLoading(false);
      replace(null);
      return;
    }
    if (current.current?.fileName === fileName) return;
    let cancelled = false;
    setLoading(true);
    void (async () => {
      const [blob, skinImport] = await Promise.all([
        fetch(preset.url)
          .then((res) => (res.ok ? res.blob() : null))
          .catch(() => null),
        import("../lib/skinImport"),
      ]);
      const loaded = blob ? await skinImport.importOsk(blob, fileName).catch(() => null) : null;
      if (cancelled) {
        loaded?.dispose();
        return;
      }
      setLoading(false);
      if (!loaded) {
        setFailed(true);
        replace(null);
        return;
      }
      replace({ fileName, skin: loaded, keymode: (keys) => skinImport.keymodeSkin(loaded, keys) });
    })();
    return () => {
      cancelled = true;
    };
  }, [fileName]);

  useEffect(() => () => current.current?.skin.dispose(), []);
  return { skin, loading, failed };
}

export function SharedMapPage({
  slug,
  onOpen,
  cascadeTag = true,
  hitsounds = true,
}: {
  slug: string;
  /**
   * Opens the map in Cascade. With a difficulty's name, a playtest of it
   * starts once the map is open.
   */
  onOpen: (file: File, playtestDifficulty?: string) => void;
  /** Adds "Cascade" to the tags of the .osz this page builds; defaults to on. */
  cascadeTag?: boolean;
  /** Whether autoplay sounds its hits, from the app's hitsound setting. */
  hitsounds?: boolean;
}) {
  const t = useT();
  const { user } = useAuth();
  const [map, setMap] = useState<SharedMap | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "missing">("loading");
  const [busy, setBusy] = useState<"playtest" | "open" | "download" | null>(null);
  const [access, setAccess] = useState<"idle" | "sending" | "sent">("idle");
  const [accessError, setAccessError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [previewDifficultyId, setPreviewDifficultyId] = useState<string | null>(
    null,
  );
  const [settings, setSettings] = useState<SharePlayerSettings>(readSharePlayer);
  const patchSettings = useCallback((patch: Partial<SharePlayerSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      writeSharePlayer(next);
      return next;
    });
  }, []);
  const pageSkin = usePageSkin(settings.skin);

  const requestAccess = useCallback(() => {
    if (access !== "idle") return;
    setAccess("sending");
    setAccessError(null);
    requestSharedMapAccess(slug)
      .then(() => setAccess("sent"))
      .catch((e: unknown) => {
        setAccess("idle");
        setAccessError(
          e instanceof Error ? e.message : "Could not send the request.",
        );
      });
  }, [access, slug]);

  useEffect(() => {
    let cancelled = false;
    setState("loading");
    setPreviewDifficultyId(null);
    loadSharedMap(slug)
      .then((found) => {
        if (cancelled) return;
        setMap(found);
        setState(found ? "ready" : "missing");
        if (found) void countSharedView(slug).catch(() => {});
      })
      .catch(() => {
        if (!cancelled) setState("missing");
      });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  useEffect(() => {
    if (!map) return;
    const previous = document.title;
    document.title = `${map.artist ? `${map.artist} - ` : ""}${map.title} | Cascade`;
    return () => {
      document.title = previous;
    };
  }, [map]);

  const chips = useMemo(
    () =>
      map
        ? cardChips({
            title: map.title,
            artist: map.artist,
            creator: map.creator,
            keyCounts: map.keyCounts,
            starRating: map.starRating,
            lengthMs: map.lengthMs,
            bpm: map.bpm,
            noteCount: map.noteCount,
          })
        : [],
    [map],
  );

  const previewDifficulties = useMemo(
    () =>
      map?.data.difficulties.filter((difficulty) => difficulty.notes.length) ??
      [],
    [map],
  );

  const previewOptions = useMemo(() => {
    return previewDifficulties
      .map((difficulty) => ({
        id: difficulty.id,
        label: difficulty.name,
        keyCount: difficulty.keyCount,
        starRating: computeStarRating(difficulty.notes, difficulty.keyCount),
      }))
      .sort((a, b) => a.starRating - b.starRating);
  }, [previewDifficulties]);

  const preview = useMemo(() => {
    return (
      previewDifficulties.find(
        (difficulty) => difficulty.id === previewDifficultyId,
      ) ??
      previewDifficulties.find(
        (difficulty) => difficulty.id === previewOptions[0]?.id,
      ) ??
      null
    );
  }, [previewDifficulties, previewDifficultyId, previewOptions]);

  const previewAudioUrl =
    preview && map
      ? resolveSharedAudioUrl(
          map.audioUrls,
          map.audioUrl,
          preview.audioFilename,
        )
      : null;

  const previewTimingPoints = useMemo(
    () =>
      preview?.timingPoints.length ? preview.timingPoints : (map?.data.timingPoints ?? []),
    [preview, map],
  );

  const keymode = useMemo(
    () => (pageSkin.skin && preview ? pageSkin.skin.keymode(preview.keyCount) : null),
    [pageSkin.skin, preview],
  );

  const makeOsz = useCallback(async (): Promise<Blob | null> => {
    if (!map) return null;
    const legacyAudioName =
      map.data.difficulties.find((difficulty) => difficulty.audioFilename)
        ?.audioFilename ?? "audio.mp3";
    const audioSources = Object.entries(map.audioUrls);
    if (!audioSources.length && map.audioUrl) {
      audioSources.push([legacyAudioName, map.audioUrl]);
    }
    const [{ buildOsz }, [audioResults, background]] = await Promise.all([
      import("../lib/oszExport"),
      Promise.all([
        Promise.all(
          audioSources.map(([name, url]) => fetchAsset(url, name)),
        ),
        fetchAsset(map.backgroundUrl, "background.jpg"),
      ]),
    ]);
    const audio = audioResults.filter(
      (file): file is LoadedFile => file !== null,
    );
    if (audioSources.length > 0 && audio.length !== audioSources.length) {
      throw new Error(t("shared.audioFailed"));
    }
    const legacyAudio = Object.keys(map.audioUrls).length ? null : audio[0];
    const difficulties = map.data.difficulties.map((d) => ({
      ...d,
      audioFilename: legacyAudio?.name ?? d.audioFilename,
      backgroundFilename: background
        ? background.name
        : d.backgroundFilename,
    }));
    return buildOsz({
      meta: map.data.meta,
      difficulties,
      timingPoints: map.data.timingPoints,
      audioFiles: Object.fromEntries(audio.map((file) => [file.name, file])),
      bgFiles: background ? { [background.name]: background } : {},
      cascadeTag,
    });
  }, [map, cascadeTag, t]);

  const open = useCallback(
    async (playtest: boolean) => {
      if (!map || busy) return;
      setBusy(playtest ? "playtest" : "open");
      setActionError(null);
      try {
        const blob = await makeOsz();
        if (blob) {
          onOpen(
            new File([blob], `${map.title || "map"}.osz`),
            playtest && preview ? preview.name : undefined,
          );
        }
      } catch (error) {
        setActionError(
          error instanceof Error ? error.message : "Could not open this map.",
        );
      } finally {
        setBusy(null);
      }
    },
    [busy, makeOsz, map, onOpen, preview],
  );

  const download = useCallback(async () => {
    if (!map || busy) return;
    setBusy("download");
    setActionError(null);
    try {
      const blob = await makeOsz();
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${map.artist ? `${map.artist} - ` : ""}${map.title || "map"}.osz`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch (error) {
      setActionError(
        error instanceof Error ? error.message : "Could not download this map.",
      );
    } finally {
      setBusy(null);
    }
  }, [busy, makeOsz, map]);

  if (state === "loading") {
    return (
      <div className="grid h-full place-items-center text-sm text-slate-400">
        {t("shared.loading")}
      </div>
    );
  }

  if (state === "missing" || !map) {
    return (
      <div className="grid h-full place-items-center px-6 text-center">
        <div>
          <p className="text-lg font-semibold text-slate-200">
            {t("shared.notFound")}
          </p>
          <a
            href="/"
            className="mt-4 inline-block rounded-xl bg-accent px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-accent-soft"
          >
            {t("shared.toEditor")}
          </a>
        </div>
      </div>
    );
  }

  const star = map.starRating ?? 0;
  const skinOptions = [
    { value: "none", label: "Cascade" },
    ...PRESET_SKINS.map((preset) => ({ value: preset.fileName, label: preset.name })),
  ];

  return (
    <div className="h-full overflow-y-auto">
      <div className="relative min-h-full">
        {map.backgroundUrl && (
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            <img
              src={map.backgroundUrl}
              alt=""
              aria-hidden
              className="absolute inset-0 h-full w-full scale-105 object-cover opacity-30 blur-[3px]"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-ink-900/85 via-ink-900/75 to-ink-900/95" />
          </div>
        )}

        <div className="relative mx-auto flex max-w-4xl flex-col px-5 py-10 sm:px-6 sm:py-12">
          <a
            href="/"
            className="mb-8 flex items-center gap-3 self-start text-slate-300 transition hover:text-white"
          >
            <img src="/favicon.png?v=4" alt="" aria-hidden className="h-8 w-8 rounded-lg" />
            <span className="text-base font-bold">Cascade</span>
          </a>

          <h1 className="text-3xl font-bold leading-tight text-slate-100 sm:text-4xl">
            {map.title || t("common.untitled")}
          </h1>
          {map.artist && (
            <p className="mt-2 text-lg text-slate-400">{map.artist}</p>
          )}
          {map.creator && (
            <p className="mt-1 text-sm font-medium text-slate-300">
              {t("shared.mappedBy", { name: map.creator })}
            </p>
          )}

          <div className="mt-5 flex flex-wrap items-center gap-2">
            {star > 0 && (
              <span
                className="rounded-lg px-3 py-1.5 text-sm font-bold"
                style={{ background: starColor(star), color: starTextOn(star) }}
              >
                ★ {star.toFixed(2)}
              </span>
            )}
            {chips.map((chip) => (
              <span
                key={chip}
                className="rounded-lg bg-white/10 px-3 py-1.5 text-sm text-slate-300"
              >
                {chip}
              </span>
            ))}
          </div>

          {preview && (
            <section className="mt-8" aria-label={t("shared.preview")}>
              <SharedMapPlayer
                key={preview.id}
                difficulty={preview}
                timingPoints={previewTimingPoints}
                audioUrl={previewAudioUrl}
                scrollSpeed={settings.scrollSpeed}
                skin={pageSkin.skin?.skin ?? null}
                keymode={keymode}
                volume={settings.volume}
                hitsounds={hitsounds}
              />
              <div className="mt-4 grid gap-x-5 gap-y-3 sm:grid-cols-2 lg:grid-cols-4">
                {previewOptions.length > 1 && (
                  <label className="grid gap-1.5">
                    <span className="flex h-4 items-center text-xs font-medium text-slate-400">{t("shared.difficulty")}</span>
                    <Dropdown
                      className="w-full"
                      aria-label={t("shared.difficulty")}
                      value={preview.id}
                      options={previewOptions.map((option) => ({
                        value: option.id,
                        label: `${option.label || t("common.untitled")} · ${option.keyCount}K · ★ ${option.starRating.toFixed(2)}`,
                      }))}
                      onChange={setPreviewDifficultyId}
                    />
                  </label>
                )}
                <label className="grid gap-1.5">
                  <span className="flex h-4 items-center justify-between text-xs font-medium text-slate-400">
                    {t("nav.skin")}
                    {pageSkin.loading && <span className="text-slate-500">{t("common.loading")}</span>}
                    {pageSkin.failed && <span className="text-rose-300">{t("shared.skinFailed")}</span>}
                  </span>
                  <Dropdown
                    className="w-full"
                    aria-label={t("nav.skin")}
                    value={settings.skin}
                    options={skinOptions}
                    onChange={(skin) => patchSettings({ skin })}
                  />
                </label>
                <div className="grid gap-1.5">
                  <span className="flex h-4 items-center justify-between text-xs font-medium text-slate-400">
                    {t("settings.scrollSpeed")}
                    <span className="tabular-nums text-slate-200">{settings.scrollSpeed}</span>
                  </span>
                  <Slider
                    className="h-9"
                    value={settings.scrollSpeed}
                    min={SHARE_MIN_SCROLL_SPEED}
                    max={SHARE_MAX_SCROLL_SPEED}
                    onChange={(scrollSpeed) => patchSettings({ scrollSpeed })}
                    aria-label={t("settings.scrollSpeed")}
                  />
                </div>
                <div className="grid gap-1.5">
                  <span className="flex h-4 items-center justify-between text-xs font-medium text-slate-400">
                    {t("shared.volume")}
                    <span className="tabular-nums text-slate-200">{Math.round(settings.volume * 100)}%</span>
                  </span>
                  <Slider
                    className="h-9"
                    value={Math.round(settings.volume * 100)}
                    min={0}
                    max={100}
                    onChange={(volume) => patchSettings({ volume: volume / 100 })}
                    aria-label={t("shared.volume")}
                  />
                </div>
              </div>
            </section>
          )}

          <div className="mt-8 flex flex-wrap gap-3">
            {preview && (
              <button
                type="button"
                onClick={() => void open(true)}
                disabled={busy !== null}
                title={t("shared.playtestHint")}
                className="rounded-xl bg-accent px-6 py-3 text-sm font-semibold text-white transition hover:bg-accent-soft disabled:opacity-60"
              >
                {busy === "playtest" ? t("common.loading") : t("shared.playtest")}
              </button>
            )}
            <button
              type="button"
              onClick={() => void open(false)}
              disabled={busy !== null}
              className={
                preview
                  ? "rounded-xl border border-white/15 px-6 py-3 text-sm font-semibold text-slate-200 transition hover:bg-white/5 disabled:opacity-60"
                  : "rounded-xl bg-accent px-6 py-3 text-sm font-semibold text-white transition hover:bg-accent-soft disabled:opacity-60"
              }
            >
              {busy === "open" ? t("common.loading") : t("shared.openInCascade")}
            </button>
            <button
              type="button"
              onClick={download}
              disabled={busy !== null}
              className="rounded-xl border border-white/15 px-6 py-3 text-sm font-semibold text-slate-200 transition hover:bg-white/5 disabled:opacity-60"
            >
              {busy === "download" ? t("common.loading") : t("shared.download")}
            </button>
            {user && user.id !== map.owner && (
              <button
                type="button"
                onClick={requestAccess}
                disabled={access !== "idle"}
                className="rounded-xl border border-white/15 px-6 py-3 text-sm font-semibold text-slate-200 transition hover:bg-white/5 disabled:opacity-60"
              >
                {access === "sent"
                  ? t("shared.accessSent")
                  : access === "sending"
                    ? t("common.loading")
                    : t("shared.requestAccess")}
              </button>
            )}
          </div>

          {accessError && (
            <p className="mt-3 text-sm text-rose-400">{accessError}</p>
          )}
          {actionError && (
            <p className="mt-3 text-sm text-rose-400">{actionError}</p>
          )}

          <p className="mt-10 text-xs text-slate-500">
            {formatLength(map.lengthMs) ?? ""}
          </p>
        </div>
      </div>
    </div>
  );
}
