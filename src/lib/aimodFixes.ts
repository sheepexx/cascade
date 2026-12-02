import {
  AIMOD_BG_MAX,
  AIMOD_BG_MAX_MB,
  AIMOD_MAX_BITRATE_KBPS,
  type AiModFixFailure,
} from "./aimod";
import { lameScriptUrl } from "./lameEncoder";
import type { Mp3EncodeRequest, Mp3EncodeResponse } from "./mp3EncodeTypes";

/**
 * The work behind AiMod's Resolve button: the song re-encoded as an MP3
 * within the bitrate limit, and the background scaled down and saved as a
 * JPEG within the size limits.
 */

class AiModFixError extends Error {
  constructor(readonly reason: AiModFixFailure, detail?: string) {
    super(detail ? `${reason}: ${detail}` : reason);
  }
}

/** The song is re-encoded at this rate, osu!'s usual one. */
const FIX_SAMPLE_RATE = 44100;
/** The highest bitrate the Ranking Criteria allow for an MP3. */
const FIX_MP3_KBPS = AIMOD_MAX_BITRATE_KBPS;

/**
 * How late lamejs's output plays once decoded: its 576-sample encoder delay
 * plus the decoder's 529. Measured in Edge on a click at 1 s, which came back
 * at 1 s + 1105 samples at both 128 and 192 kbps. The file carries no gapless
 * header saying so, so osu! plays the delay too; dropping that many samples
 * from the start keeps every note where it was mapped.
 */
const LAME_DELAY_SAMPLES = 1105;

/** Re-encodes a song as a FIX_MP3_KBPS MP3, timed exactly like the original. */
export async function reencodeSong(
  blob: Blob,
  onProgress?: (done: number) => void,
): Promise<Blob> {
  let decoded: AudioBuffer;
  try {
    const context = new OfflineAudioContext(2, 1, FIX_SAMPLE_RATE);
    decoded = await context.decodeAudioData(await blob.arrayBuffer());
  } catch (err) {
    throw new AiModFixError("decode", err instanceof Error ? err.message : undefined);
  }
  // Copies, so the decoded buffer's own memory isn't detached by the transfer.
  const channels = Array.from(
    { length: Math.min(2, decoded.numberOfChannels) },
    (_, i) => decoded.getChannelData(i).slice(),
  );
  return encodeMp3(channels, decoded.sampleRate, FIX_MP3_KBPS, onProgress);
}

function encodeMp3(
  channels: Float32Array[],
  sampleRate: number,
  kbps: number,
  onProgress?: (done: number) => void,
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    let worker: Worker;
    try {
      worker = new Worker(new URL("./mp3EncodeWorker.ts", import.meta.url));
    } catch (err) {
      reject(new AiModFixError("encode", err instanceof Error ? err.message : undefined));
      return;
    }
    worker.onmessage = (event: MessageEvent<Mp3EncodeResponse>) => {
      const data = event.data;
      if (data.type === "progress") {
        onProgress?.(data.done);
        return;
      }
      worker.terminate();
      if (data.type === "done") resolve(new Blob(data.chunks as BlobPart[], { type: "audio/mpeg" }));
      else reject(new AiModFixError("encode", data.message));
    };
    worker.onerror = (event) => {
      worker.terminate();
      reject(new AiModFixError("encode", event.message));
    };
    const request: Mp3EncodeRequest = {
      lameUrl: lameScriptUrl(),
      channels,
      sampleRate,
      kbps,
      skipSamples: LAME_DELAY_SAMPLES,
    };
    worker.postMessage(request, channels.map((channel) => channel.buffer as ArrayBuffer));
  });
}

/** The largest size within `max` with the same shape, never enlarged. */
export function fitWithin(
  width: number,
  height: number,
  max: { width: number; height: number },
): { width: number; height: number } {
  const scale = Math.min(1, max.width / width, max.height / height);
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

/** JPEG qualities tried in turn until the file fits; the first is near lossless to the eye. */
const JPEG_QUALITIES = [0.92, 0.86, 0.8, 0.72, 0.64];
/** Each further pass shrinks the image this much, for the rare one that still won't fit. */
const SHRINK_STEP = 0.85;
const SHRINK_PASSES = 4;

function canvasJpeg(source: ImageBitmap, width: number, height: number, quality: number): Promise<Blob | null> {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) return Promise.resolve(null);
  // osu! shows backgrounds over black, so transparency flattens onto black.
  context.fillStyle = "#000";
  context.fillRect(0, 0, width, height);
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  context.drawImage(source, 0, 0, width, height);
  return new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
}

/**
 * Scales a background to fit AIMOD_BG_MAX and saves it as a JPEG under
 * AIMOD_BG_MAX_MB, at the highest quality that fits.
 */
export async function shrinkBackground(blob: Blob): Promise<Blob> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(blob);
  } catch (err) {
    throw new AiModFixError("decode", err instanceof Error ? err.message : undefined);
  }
  try {
    const maxBytes = AIMOD_BG_MAX_MB * 1024 * 1024;
    let { width, height } = fitWithin(bitmap.width, bitmap.height, AIMOD_BG_MAX);
    for (let pass = 0; pass < SHRINK_PASSES; pass++) {
      for (const quality of JPEG_QUALITIES) {
        const jpeg = await canvasJpeg(bitmap, width, height, quality);
        if (!jpeg) throw new AiModFixError("encode");
        if (jpeg.size <= maxBytes) return jpeg;
      }
      width = Math.max(1, Math.round(width * SHRINK_STEP));
      height = Math.max(1, Math.round(height * SHRINK_STEP));
    }
    throw new AiModFixError("tooLarge");
  } finally {
    bitmap.close();
  }
}

/**
 * The name a converted file gets: the same name when it already has the right
 * extension, otherwise the new extension, numbered if another file has it.
 */
export function convertedFileName(name: string, ext: "mp3" | "jpg", taken: Iterable<string>): string {
  const dot = name.lastIndexOf(".");
  const base = dot > 0 ? name.slice(0, dot) : name;
  const current = dot > 0 ? name.slice(dot + 1).toLowerCase() : "";
  if (current === ext || (ext === "jpg" && current === "jpeg")) return name;
  const used = new Set([...taken].map((n) => n.toLowerCase()));
  let candidate = `${base}.${ext}`;
  for (let n = 2; used.has(candidate.toLowerCase()); n++) candidate = `${base} (${n}).${ext}`;
  return candidate;
}
