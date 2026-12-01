import { useDeferredValue, useMemo, useRef } from "react";
import type { ManiaNote } from "../types";
import { computeStarRating } from "../lib/starRating";
import { maniaMaxPP } from "../lib/performance";
import { useT } from "../lib/i18n";
import { RollingNumber } from "./ui/RollingNumber";
import { useSlidingPlate } from "./ui/useSlidingPlate";

const PLAYBACK_RATES = [0.25, 0.5, 0.75, 1] as const;

type Props = {
  embedded?: boolean;
  notes: ManiaNote[];
  keyCount: number;
  playbackRate: number;
  onPlaybackRateChange: (rate: number) => void;
};

/**
 * The playback speed presets and the max pp, as chips. In the editor it sits
 * in a playfield corner (CornerStacks places it); embedded, it wraps in a panel.
 */

export function PPCounter({
  embedded,
  notes,
  keyCount,
  playbackRate,
  onPlaybackRateChange,
}: Props) {
  const t = useT();
  // Trails an edit by a render, so placing a note on a huge map is not held
  // up by working out its star rating.
  const deferredNotes = useDeferredValue(notes);
  const pp = useMemo(() => {
    const star = computeStarRating(deferredNotes, keyCount);
    return maniaMaxPP(star, deferredNotes);
  }, [deferredNotes, keyCount]);

  const ratesRef = useRef<HTMLDivElement | null>(null);
  const activeRate = PLAYBACK_RATES.find((rate) => Math.abs(playbackRate - rate) < 0.001);
  const slowedRate = activeRate !== undefined && activeRate < 1;
  const plate = useSlidingPlate(
    ratesRef,
    activeRate === undefined ? null : `[data-rate="${activeRate}"]`,
  );

  return (
    <div
      className={`${embedded ? "flex-wrap" : ""} flex select-none items-stretch gap-1.5 transition-opacity duration-300`}
    >
      <div className="float-chip flex items-center gap-2 py-1 pl-2.5 pr-1">
        <span className="text-2xs font-medium text-slate-400">{t("pp.speed")}</span>
        <div ref={ratesRef} className="relative flex gap-0.5 rounded-md bg-black/30 p-0.5">
          {/* One plate slides to the chosen speed; it turns accent once
              playback is slowed, a state the mapper must not forget. */}
          {plate.box && (
            <span
              aria-hidden
              className={`sliding-plate absolute rounded ${
                slowedRate ? "bg-accent" : "bg-ink-500 shadow-[0_1px_2px_rgb(0_0_0/0.4)]"
              } ${plate.settled ? "" : "!transition-none"}`}
              style={plate.style}
            />
          )}
          {PLAYBACK_RATES.map((rate) => {
            const on = Math.abs(playbackRate - rate) < 0.001;
            const slowed = on && rate < 1;
            return (
              <button
                key={rate}
                onClick={() => onPlaybackRateChange(rate)}
                aria-pressed={on}
                data-rate={rate}
                className={`relative h-6 rounded px-2 text-xs font-medium tabular-nums transition-colors duration-200 ${
                  slowed
                    ? "text-white"
                    : on
                      ? "text-slate-50"
                      : "text-slate-400 hover:text-slate-100"
                }`}
              >
                {Math.round(rate * 100)}%
              </button>
            );
          })}
        </div>
      </div>

      <div className="float-chip pointer-events-none flex flex-col justify-center px-3 py-1 text-right">
        <div className="flex items-baseline justify-end gap-1">
          <RollingNumber
            value={Math.round(pp)}
            className="font-display text-lg font-bold leading-none tabular-nums text-slate-50"
          />
          <span className="text-2xs font-semibold text-slate-400">pp</span>
        </div>
        <div className="mt-0.5 text-[10px] leading-none text-slate-500">{t("pp.maxSs")}</div>
      </div>
    </div>
  );
}
