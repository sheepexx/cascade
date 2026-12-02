/** Messages between the main thread and mp3EncodeWorker. */

export type Mp3EncodeRequest = {
  /** lamejs's script, absolute, for the worker's importScripts. */
  lameUrl: string;
  /** One or two channels of PCM in -1..1, transferred to the worker. */
  channels: Float32Array[];
  sampleRate: number;
  kbps: number;
  /** Samples dropped from the start, to cancel the delay the encoder adds. */
  skipSamples: number;
};

export type Mp3EncodeResponse =
  | { type: "progress"; done: number }
  | { type: "done"; chunks: Uint8Array[] }
  | { type: "error"; message: string };
