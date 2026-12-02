import {
  useCallback,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
} from "react";
import type {
  AiModFix,
  AiModFixFailure,
  AiModFixProgress,
  AiModIssue,
  ResolvedAiModFix,
  ResolvedAiModIssue,
} from "../lib/aimod";
import type { Difficulty, LoadedFile } from "../types";
import { loadFile } from "./appUtils";

type Files = Record<string, LoadedFile>;

type Args = {
  audioFiles: Files;
  bgFiles: Files;
  audioFilesRef: MutableRefObject<Files>;
  bgFilesRef: MutableRefObject<Files>;
  setAudioFiles: Dispatch<SetStateAction<Files>>;
  setBgFiles: Dispatch<SetStateAction<Files>>;
  setDifficulties: Dispatch<SetStateAction<Difficulty[]>>;
  markStructural: () => void;
  announceAssetChange: (action: string) => void;
  canEditRef: MutableRefObject<boolean>;
};

const FIELD = { audio: "audioFilename", background: "backgroundFilename" } as const;

function failureOf(err: unknown): AiModFixFailure {
  const reason = (err as { reason?: unknown } | null)?.reason;
  return reason === "decode" || reason === "tooLarge" ? reason : "encode";
}

/**
 * AiMod's Resolve and Undo. A fix swaps the file the way choosing one in Map
 * Settings does (saved, synced to collaborators, every difficulty that used
 * it pointed at the new name) and keeps the original so Undo can swap it
 * back. An applied fix is only offered for Undo while its file is still the
 * one it produced.
 */
export function useAiModFixes({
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
}: Args) {
  const [progress, setProgress] = useState<Record<string, AiModFixProgress>>({});
  const progressRef = useRef(progress);
  progressRef.current = progress;
  const [resolved, setResolved] = useState<ResolvedAiModFix[]>([]);
  const resolvedRef = useRef(resolved);
  resolvedRef.current = resolved;

  const updateProgress = useCallback((key: string, value: AiModFixProgress | null) => {
    setProgress((prev) => {
      const next = { ...prev };
      if (value) next[key] = value;
      else delete next[key];
      return next;
    });
  }, []);

  const filesRef = useCallback(
    (kind: AiModFix["kind"]) => (kind === "audio" ? audioFilesRef : bgFilesRef),
    [audioFilesRef, bgFilesRef],
  );

  // Resolves to the blob as stored: loading a File copies it into a new Blob,
  // and that copy is what later comparisons have to match.
  const swapFile = useCallback(
    async (kind: AiModFix["kind"], from: string, to: string, blob: Blob): Promise<Blob> => {
      const loaded = await loadFile(new File([blob], to, { type: blob.type }));
      const setFiles = kind === "audio" ? setAudioFiles : setBgFiles;
      setFiles((prev) => {
        const next = { ...prev };
        for (const name of new Set([from, to])) {
          if (next[name]) URL.revokeObjectURL(next[name].url);
          delete next[name];
        }
        next[to] = loaded;
        return next;
      });
      if (to !== from) {
        const field = FIELD[kind];
        setDifficulties((prev) =>
          prev.map((d) => (d[field] === from ? { ...d, [field]: to } : d)),
        );
      }
      markStructural();
      announceAssetChange(kind === "audio" ? "changed the audio" : "changed the background");
      return loaded.blob;
    },
    [setAudioFiles, setBgFiles, setDifficulties, markStructural, announceAssetChange],
  );

  const resolve = useCallback(
    async (issue: AiModIssue, key: string, issues: ResolvedAiModIssue[], anchor: string | null) => {
      const fix = issue.fix;
      if (!fix || !canEditRef.current) return;
      if (progressRef.current[key]?.status === "working") return;
      const original = filesRef(fix.kind).current[fix.file];
      if (!original) return;
      updateProgress(key, { status: "working", progress: fix.kind === "audio" ? 0 : null });
      try {
        const fixes = await import("../lib/aimodFixes");
        const blob =
          fix.kind === "audio"
            ? await fixes.reencodeSong(original.blob, (done) =>
                updateProgress(key, { status: "working", progress: done }),
              )
            : await fixes.shrinkBackground(original.blob);
        // Replaced or removed while this ran: the result no longer applies.
        const files = filesRef(fix.kind).current;
        if (files[fix.file]?.blob !== original.blob) {
          updateProgress(key, null);
          return;
        }
        const name = fixes.convertedFileName(
          fix.file,
          fix.kind === "audio" ? "mp3" : "jpg",
          Object.keys(files).filter((n) => n !== fix.file),
        );
        const stored = await swapFile(fix.kind, fix.file, name, blob);
        setResolved((prev) => [
          ...prev.filter((entry) => entry.key !== key),
          {
            key,
            kind: fix.kind,
            issues,
            anchor,
            before: { name: fix.file, blob: original.blob },
            after: { name, blob: stored },
          },
        ]);
        updateProgress(key, null);
      } catch (err) {
        console.error("AiMod fix failed:", err);
        updateProgress(key, { status: "failed", reason: failureOf(err) });
      }
    },
    [canEditRef, filesRef, swapFile, updateProgress],
  );

  const undo = useCallback(
    async (key: string) => {
      const entry = resolvedRef.current.find((r) => r.key === key);
      if (!entry || !canEditRef.current) return;
      const current = filesRef(entry.kind).current[entry.after.name];
      if (current?.blob === entry.after.blob) {
        await swapFile(entry.kind, entry.after.name, entry.before.name, entry.before.blob);
      }
      setResolved((prev) => prev.filter((r) => r.key !== key));
    },
    [canEditRef, filesRef, swapFile],
  );

  // A fix whose file has since been replaced, removed or reverted can't be undone.
  const applied = useMemo(
    () =>
      resolved.filter(
        (r) => (r.kind === "audio" ? audioFiles : bgFiles)[r.after.name]?.blob === r.after.blob,
      ),
    [resolved, audioFiles, bgFiles],
  );

  return { fixProgress: progress, resolvedFixes: applied, resolveAiModFix: resolve, undoAiModFix: undo };
}
