import type { ReactNode } from "react";
import type { Difficulty, LoadedFile } from "../../types";
import type { SampleFile } from "../../lib/mapSamples";
import { CLOUD_PROJECT_BYTE_LIMIT, namesInUse, songFor } from "../../lib/filesInUse";
import { formatBytes } from "../../lib/progress";
import { useT } from "../../lib/i18n";
import { Button } from "../ui/Controls";
import { MusicNoteIcon } from "../ui/Icons";

type Props = {
  audio: Record<string, LoadedFile>;
  backgrounds: Record<string, LoadedFile>;
  samples: Record<string, SampleFile>;
  difficulties: Difficulty[];
  activeDiff?: Difficulty;
  /** Left out when the map is read-only. */
  onUseSong?: (name: string) => void;
  onUseBackground?: (name: string) => void;
  onRemove?: (kind: "audio" | "bg", name: string) => void;
};

const MAX_MB = CLOUD_PROJECT_BYTE_LIMIT / 1048576;

/**
 * Every song and background the map holds, with its size and the
 * difficulties that use it, and the total a cloud save would carry. A song
 * or background can be put on the open difficulty from here, and a file
 * nothing uses can be removed: it isn't saved, uploaded or exported either way.
 */
export function MapFilesList({
  audio,
  backgrounds,
  samples,
  difficulties,
  activeDiff,
  onUseSong,
  onUseBackground,
  onRemove,
}: Props) {
  const t = useT();
  const songUsers = new Map<string, string[]>();
  for (const d of difficulties) {
    const name = songFor(d, audio);
    if (name) songUsers.set(name, [...(songUsers.get(name) ?? []), d.name]);
  }
  const bgUsers = new Map<string, string[]>();
  for (const d of difficulties) {
    const name = d.backgroundFilename;
    if (name && backgrounds[name]) bgUsers.set(name, [...(bgUsers.get(name) ?? []), d.name]);
  }
  const kept = namesInUse(difficulties, { audio, bg: backgrounds, video: {} });
  const sampleList = Object.values(samples);
  const sampleBytes = sampleList.reduce((sum, s) => sum + s.blob.size, 0);
  const cloudBytes =
    [...kept.audio].reduce((sum, n) => sum + (audio[n]?.blob.size ?? 0), 0) +
    [...kept.bg].reduce((sum, n) => sum + (backgrounds[n]?.blob.size ?? 0), 0) +
    sampleBytes;
  const over = cloudBytes > CLOUD_PROJECT_BYTE_LIMIT;
  const activeSong = activeDiff ? songFor(activeDiff, audio) : null;

  const usedText = (users: string[] | undefined) =>
    !users?.length
      ? null
      : users.length === difficulties.length && difficulties.length > 1
        ? t("mapFiles.usedByAll")
        : t("mapFiles.usedBy", { names: users.map((n) => n.trim() || t("lib.difficulty")).join(", ") });

  const songs = Object.values(audio);
  const bgs = Object.values(backgrounds);
  if (!songs.length && !bgs.length && !sampleList.length) return null;

  return (
    <section className="flex flex-col gap-2 border-t border-white/[0.06] pt-3">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="font-display text-sm font-semibold text-slate-100">{t("mapFiles.title")}</h3>
        <span
          className={`text-xs tabular-nums ${over ? "text-rose-300" : "text-slate-400"}`}
          title={t("mapFiles.limitTitle", { max: MAX_MB })}
        >
          {t("mapFiles.total", { size: formatBytes(cloudBytes), max: MAX_MB })}
        </span>
      </div>
      <div
        className="h-1 overflow-hidden rounded-full bg-white/[0.06]"
        role="meter"
        aria-label={t("mapFiles.limitTitle", { max: MAX_MB })}
        aria-valuemin={0}
        aria-valuemax={CLOUD_PROJECT_BYTE_LIMIT}
        aria-valuenow={Math.min(cloudBytes, CLOUD_PROJECT_BYTE_LIMIT)}
        aria-valuetext={formatBytes(cloudBytes)}
      >
        <div
          className={`h-full rounded-full ${over ? "bg-rose-400" : "bg-slate-400"}`}
          style={{ width: `${Math.min(100, (cloudBytes / CLOUD_PROJECT_BYTE_LIMIT) * 100)}%` }}
        />
      </div>
      <p className="text-[11px] text-slate-500">{t("mapFiles.hint", { max: MAX_MB })}</p>

      <ul className="-mx-2 flex flex-col">
        {songs.map((file) => {
          const used = usedText(songUsers.get(file.name));
          return (
            <FileRow
              key={`audio:${file.name}`}
              thumb={<MusicNoteIcon className="h-4 w-4" />}
              name={file.name}
              size={file.blob.size}
              used={used}
              actions={
                <>
                  {onUseSong && activeDiff && file.name !== activeSong && (
                    <Button size="sm" variant="primary" onClick={() => onUseSong(file.name)}>
                      {t("mapFiles.useHere")}
                    </Button>
                  )}
                  {onRemove && !used && (
                    <Button
                      size="sm"
                      onClick={() => onRemove("audio", file.name)}
                      title={t("mapFiles.removeTitle", { file: file.name })}
                    >
                      {t("common.remove")}
                    </Button>
                  )}
                </>
              }
            />
          );
        })}
        {bgs.map((file) => {
          const used = usedText(bgUsers.get(file.name));
          return (
            <FileRow
              key={`bg:${file.name}`}
              thumb={<img src={file.url} alt="" className="h-full w-full object-cover" />}
              name={file.name}
              size={file.blob.size}
              used={used}
              actions={
                <>
                  {onUseBackground && activeDiff && file.name !== activeDiff.backgroundFilename && (
                    <Button size="sm" variant="primary" onClick={() => onUseBackground(file.name)}>
                      {t("mapFiles.useHere")}
                    </Button>
                  )}
                  {onRemove && !used && (
                    <Button
                      size="sm"
                      onClick={() => onRemove("bg", file.name)}
                      title={t("mapFiles.removeTitle", { file: file.name })}
                    >
                      {t("common.remove")}
                    </Button>
                  )}
                </>
              }
            />
          );
        })}
        {sampleList.length > 0 && (
          <FileRow
            thumb={<SampleGlyph />}
            name={t("mapFiles.samples")}
            size={sampleBytes}
            used={t("mapFiles.sampleCount", { count: sampleList.length })}
          />
        )}
      </ul>
    </section>
  );
}

function FileRow({
  thumb,
  name,
  size,
  used,
  actions,
}: {
  thumb: ReactNode;
  name: string;
  size: number;
  /** Who uses it; null marks a file nothing uses. */
  used: string | null;
  actions?: ReactNode;
}) {
  const t = useT();
  return (
    <li className="group flex items-center gap-3 rounded-md px-2 py-1.5 hover:bg-white/[0.04]">
      <span className="grid h-8 w-8 shrink-0 place-items-center overflow-hidden rounded-md bg-white/[0.05] text-slate-400 ring-1 ring-inset ring-white/[0.06]">
        {thumb}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm text-slate-200" title={name}>
          {name}
        </p>
        <p className="truncate text-xs text-slate-400" title={used ?? undefined}>
          <span className="tabular-nums">{formatBytes(size)}</span>
          <span className="text-slate-600"> · </span>
          {used ?? <span className="text-amber-300">{t("mapFiles.unused")}</span>}
        </p>
      </div>
      {actions && (
        <div className="flex shrink-0 items-center gap-1.5 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100">
          {actions}
        </div>
      )}
    </li>
  );
}

function SampleGlyph() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="h-4 w-4"
    >
      <path d="M4 10v4M8 7v10M12 4v16M16 8v8M20 11v2" />
    </svg>
  );
}
