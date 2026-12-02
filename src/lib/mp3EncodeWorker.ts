/**
 * Encodes PCM to MP3 off the main thread. lamejs runs at about 14x real time,
 * so a whole song takes several seconds, which would freeze the editor.
 *
 * A classic worker on purpose: lamejs is one concatenated script whose parts
 * share implicit globals, so it only works loaded as a script (see
 * lameEncoder.ts), and importScripts is how a classic worker does that. A
 * classic worker can't parse import or export either, so even the message
 * types come in as inline type references: an `import type` line would leave
 * an `export {}` behind in the compiled file.
 */
type Mp3EncodeRequest = import("./mp3EncodeTypes").Mp3EncodeRequest;
type Mp3EncodeResponse = import("./mp3EncodeTypes").Mp3EncodeResponse;

declare function importScripts(...urls: string[]): void;

type Mp3EncoderCtor = new (
  channels: number,
  sampleRate: number,
  kbps: number,
) => {
  encodeBuffer(left: Int16Array, right?: Int16Array): Int8Array;
  flush(): Int8Array;
};

const scope = self as unknown as {
  onmessage: ((event: MessageEvent<Mp3EncodeRequest>) => void) | null;
  postMessage(message: Mp3EncodeResponse, transfer?: Transferable[]): void;
  lamejs?: { Mp3Encoder?: Mp3EncoderCtor };
};

/** Samples per MP3 frame, the chunk lamejs takes at a time. */
const FRAME = 1152;
const PROGRESS_EVERY_FRAMES = 256;

function toInt16(source: Float32Array, from: number, to: number): Int16Array {
  const out = new Int16Array(to - from);
  for (let i = from; i < to; i++) {
    const s = source[i] < -1 ? -1 : source[i] > 1 ? 1 : source[i];
    out[i - from] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  return out;
}

// lamejs may hand back a view of its own buffer, so each chunk is copied out.
function copy(bytes: Int8Array): Uint8Array {
  return new Uint8Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length));
}

scope.onmessage = (event) => {
  const { lameUrl, channels, sampleRate, kbps, skipSamples } = event.data;
  try {
    if (!scope.lamejs?.Mp3Encoder) importScripts(lameUrl);
    const Encoder = scope.lamejs?.Mp3Encoder;
    if (!Encoder) throw new Error("lamejs loaded without Mp3Encoder");
    const stereo = channels.length > 1;
    const encoder = new Encoder(stereo ? 2 : 1, sampleRate, kbps);
    const length = channels[0]?.length ?? 0;
    const start = Math.min(skipSamples, length);
    const total = Math.max(1, length - start);
    const chunks: Uint8Array[] = [];
    let frames = 0;
    for (let i = start; i < length; i += FRAME) {
      const end = Math.min(i + FRAME, length);
      const left = toInt16(channels[0], i, end);
      const out = stereo
        ? encoder.encodeBuffer(left, toInt16(channels[1], i, end))
        : encoder.encodeBuffer(left);
      if (out.length) chunks.push(copy(out));
      if (++frames % PROGRESS_EVERY_FRAMES === 0)
        scope.postMessage({ type: "progress", done: (end - start) / total });
    }
    const tail = encoder.flush();
    if (tail.length) chunks.push(copy(tail));
    scope.postMessage(
      { type: "done", chunks },
      chunks.map((chunk) => chunk.buffer as ArrayBuffer),
    );
  } catch (err) {
    scope.postMessage({
      type: "error",
      message: err instanceof Error ? err.message : String(err),
    });
  }
};
