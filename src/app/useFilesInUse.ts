import { useMemo } from "react";
import { namesInUse, only, type FilesInUse } from "../lib/filesInUse";
import type { Difficulty, LoadedFile } from "../types";

type Files = Record<string, LoadedFile>;

/**
 * The files some difficulty uses (lib/filesInUse), as records that keep their
 * identity through note edits and change only when a file starts or stops
 * being used, or is replaced.
 */
export function useFilesInUse(
  difficulties: readonly Difficulty[],
  audio: Files,
  bg: Files,
  video: Files,
): FilesInUse<LoadedFile> {
  const used = namesInUse(difficulties, { audio, bg, video });
  const key = JSON.stringify([[...used.audio], [...used.bg], [...used.video]]);
  return useMemo(() => {
    const [a, b, v] = JSON.parse(key) as string[][];
    return { audio: only(audio, new Set(a)), bg: only(bg, new Set(b)), video: only(video, new Set(v)) };
  }, [key, audio, bg, video]);
}
