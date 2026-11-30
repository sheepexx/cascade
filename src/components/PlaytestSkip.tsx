import { useEffect, useMemo, useState } from "react";
import type { LoadedSkin } from "../types";
import { useT } from "../lib/i18n";
import { keyLabel } from "../lib/playtestKeybinds";

/** How much of a lead-in has to be left for a skip to be offered. */
const MIN_SKIP_MS = 1000;
/** osu!'s skip key. */
const SKIP_CODE = "Space";

/**
 * Skips a long lead-in, as osu! offers before a map's first note. Shown at
 * the bottom right until there is too little intro left to bother; Space or
 * a click jumps ahead. In osu! skin layout the skin's play-skip art is used.
 */
export function PlaytestSkip({
  target,
  getCurrentTime,
  onSkip,
  skin,
}: {
  /** Gameplay time the skip lands on. */
  target: number;
  getCurrentTime: () => number;
  onSkip: () => void;
  skin: LoadedSkin | null;
}) {
  const t = useT();
  const [visible, setVisible] = useState(() => getCurrentTime() < target - MIN_SKIP_MS);
  const [image, setImage] = useState<{ url: string; height: number } | null>(null);

  useEffect(() => {
    const check = () => setVisible(getCurrentTime() < target - MIN_SKIP_MS);
    check();
    const timer = window.setInterval(check, 100);
    return () => window.clearInterval(timer);
  }, [getCurrentTime, target]);

  const ref = useMemo(() => (skin ? (skin.files.animation("play-skip")[0] ?? null) : null), [skin]);
  useEffect(() => {
    setImage(null);
    if (!skin || !ref) return;
    let cancelled = false;
    void skin.textures.load(ref).then(async (texture) => {
      const url = await skin.files.url(ref);
      if (!cancelled && texture && url) setImage({ url, height: texture.height });
    });
    return () => {
      cancelled = true;
    };
  }, [skin, ref]);

  useEffect(() => {
    if (!visible) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== SKIP_CODE || e.repeat) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      onSkip();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [visible, onSkip]);

  if (!visible) return null;
  const title = t("playtest.skipTitle", { key: keyLabel(SKIP_CODE) });
  if (image) {
    return (
      <button
        type="button"
        onClick={onSkip}
        title={title}
        aria-label={title}
        data-testid="playtest-skip"
        className="pointer-events-auto absolute bottom-0 right-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
        // Drawn at its own size on a 768-tall screen, as osu! draws it.
        style={{ height: `${(image.height / 768) * 100}%` }}
      >
        <img src={image.url} alt="" className="h-full w-auto" draggable={false} />
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={onSkip}
      title={title}
      data-testid="playtest-skip"
      className="pointer-events-auto absolute bottom-6 right-6 flex items-center gap-2 rounded-xl border border-white/15 bg-ink-800/90 px-5 py-3 text-base font-semibold text-slate-100 shadow-2xl backdrop-blur transition duration-150 hover:bg-ink-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/70 active:scale-[0.98]"
    >
      {t("playtest.skip")}
      <span className="rounded bg-white/10 px-1.5 py-0.5 text-[11px] font-medium text-slate-300">
        {keyLabel(SKIP_CODE)}
      </span>
    </button>
  );
}
