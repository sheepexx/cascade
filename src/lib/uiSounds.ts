export type UiSound =
  | "hover"
  | "click"
  | "open"
  | "close"
  | "toggleOn"
  | "toggleOff"
  | "slider"
  | "notice"
  // What a control does, so a click says more than "something was pressed".
  | "tab"
  | "menuSelect"
  | "confirm"
  | "danger"
  | "duplicate"
  | "copy"
  | "paste"
  | "cut"
  // Typing in a text field.
  | "keyPress"
  | "keyCaps"
  | "keyDelete"
  | "keyConfirm"
  | "keyMove"
  | "keySelect"
  | "keySelectAll"
  // Hold to confirm: a tick that climbs with the hold, then the action itself.
  | "holdTick"
  | "holdConfirm"
  | "areYouSure"
  | "invite"
  | "saveToCloudDone"
  | "mapExportDone";

type SampleSound = "areYouSure" | "invite" | "saveToCloudDone" | "mapExportDone";
type SynthSound = Exclude<UiSound, SampleSound>;

const FILES: Record<SampleSound, string> = {
  areYouSure: "are-you-sure.mp3",
  invite: "invite.mp3",
  saveToCloudDone: "save-to-cloud-done.mp3",
  mapExportDone: "map-export-done.mp3",
};

const VOLUME: Record<UiSound, number> = {
  hover: 0.13,
  click: 0.25,
  open: 0.2,
  close: 0.16,
  toggleOn: 0.18,
  toggleOff: 0.16,
  slider: 0.12,
  notice: 0.18,
  tab: 0.2,
  menuSelect: 0.2,
  confirm: 0.22,
  danger: 0.22,
  duplicate: 0.22,
  copy: 0.2,
  paste: 0.2,
  cut: 0.2,
  keyPress: 0.2,
  keyCaps: 0.2,
  keyDelete: 0.2,
  keyConfirm: 0.2,
  keyMove: 0.16,
  keySelect: 0.16,
  keySelectAll: 0.18,
  holdTick: 0.2,
  holdConfirm: 0.24,
  areYouSure: 0.55,
  invite: 0.6,
  saveToCloudDone: 0.6,
  mapExportDone: 0.6,
};

const url = (file: string) => `${import.meta.env.BASE_URL}sounds/${file}`;

let enabled = true;
let masterVolume = 1;
let audioContext: AudioContext | null = null;
let noiseBuffer: AudioBuffer | null = null;
let lastHoverAt = 0;
let lastSliderAt = 0;
let lastTypingAt = 0;
const templates = new Map<UiSound, HTMLAudioElement>();

export function setUiSoundsEnabled(value: boolean): void {
  enabled = value;
}

export function setUiSoundVolume(value: number): void {
  masterVolume = Math.max(0, Math.min(1, value));
}

function isSampleSound(name: UiSound): name is SampleSound {
  return name in FILES;
}

export function isUiSound(name: string): name is UiSound {
  return name in VOLUME;
}

function template(name: SampleSound): HTMLAudioElement | null {
  if (typeof Audio === "undefined") return null;
  let el = templates.get(name);
  if (!el) {
    el = new Audio(url(FILES[name]));
    el.preload = "auto";
    templates.set(name, el);
  }
  return el;
}

function context(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Context = window.AudioContext;
  if (!Context) return null;
  if (!audioContext) audioContext = new Context();
  if (audioContext.state === "suspended") void audioContext.resume();
  return audioContext;
}

/** Half a second of white noise, made once and played from random points. */
function noise(ctx: AudioContext): AudioBuffer {
  if (noiseBuffer && noiseBuffer.sampleRate === ctx.sampleRate) return noiseBuffer;
  const buffer = ctx.createBuffer(1, Math.round(ctx.sampleRate * 0.5), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  noiseBuffer = buffer;
  return buffer;
}

type Tone = {
  from: number;
  to?: number;
  delay?: number;
  duration: number;
  gain: number;
  wave?: OscillatorType;
};

/** Filtered noise: the tactile part of a key or a snip, which a pure tone can't give. */
type Noise = {
  noise: BiquadFilterType;
  freq: number;
  q?: number;
  delay?: number;
  duration: number;
  gain: number;
};

type Layer = Tone | Noise;

function envelope(ctx: AudioContext, start: number, duration: number, gain: number): GainNode {
  const node = ctx.createGain();
  const end = start + duration;
  node.gain.setValueAtTime(0.0001, start);
  node.gain.exponentialRampToValueAtTime(
    Math.max(0.0001, gain * masterVolume),
    start + Math.min(0.009, duration / 3),
  );
  node.gain.exponentialRampToValueAtTime(0.0001, end);
  return node;
}

function tone(ctx: AudioContext, at: number, sound: Tone, pitch: number): void {
  const oscillator = ctx.createOscillator();
  const start = at + (sound.delay ?? 0);
  const end = start + sound.duration;
  oscillator.type = sound.wave ?? "sine";
  oscillator.frequency.setValueAtTime(sound.from * pitch, start);
  oscillator.frequency.exponentialRampToValueAtTime(
    Math.max(40, (sound.to ?? sound.from) * pitch),
    end,
  );
  oscillator.connect(envelope(ctx, start, sound.duration, sound.gain)).connect(ctx.destination);
  oscillator.start(start);
  oscillator.stop(end + 0.01);
}

function burst(ctx: AudioContext, at: number, sound: Noise, pitch: number): void {
  const source = ctx.createBufferSource();
  source.buffer = noise(ctx);
  const filter = ctx.createBiquadFilter();
  filter.type = sound.noise;
  filter.frequency.value = sound.freq * pitch;
  filter.Q.value = sound.q ?? 1;
  const start = at + (sound.delay ?? 0);
  source
    .connect(filter)
    .connect(envelope(ctx, start, sound.duration, sound.gain))
    .connect(ctx.destination);
  source.start(start, Math.random() * 0.4);
  source.stop(start + sound.duration + 0.01);
}

/**
 * Every synthesized sound, as layers. Each kind of action gets its own shape,
 * the way osu!lazer gives buttons, tabs, dialogs and text boxes their own
 * samples; they are all original to Cascade and need no shipped files.
 * `value` is 0..1 where a sound follows something (a slider, a hold).
 */
function layers(name: SynthSound, value: number): Layer[] {
  switch (name) {
    case "hover":
      return [{ from: 760, to: 900, duration: 0.032, gain: 0.04 }];
    case "click":
      return [
        { from: 430, to: 250, duration: 0.055, gain: 0.075, wave: "triangle" },
        { from: 850, to: 620, delay: 0.008, duration: 0.035, gain: 0.025 },
      ];
    case "open":
      return [
        { from: 420, to: 660, duration: 0.085, gain: 0.045 },
        { from: 700, to: 1040, delay: 0.025, duration: 0.1, gain: 0.035 },
      ];
    case "close":
      return [{ from: 640, to: 310, duration: 0.09, gain: 0.045 }];
    case "toggleOn":
      return [
        { from: 520, to: 720, duration: 0.055, gain: 0.045 },
        { from: 760, to: 980, delay: 0.035, duration: 0.06, gain: 0.04 },
      ];
    case "toggleOff":
      return [{ from: 620, to: 390, duration: 0.07, gain: 0.05 }];
    case "slider":
      return [
        { from: 310 + value * 690, to: 340 + value * 720, duration: 0.035, gain: 0.045, wave: "triangle" },
      ];
    case "notice":
      return [{ from: 700, to: 980, duration: 0.08, gain: 0.045 }];
    // A light, bright flick: moving between views, not doing anything.
    case "tab":
      return [
        { from: 880, to: 1170, duration: 0.04, gain: 0.04, wave: "triangle" },
        { noise: "highpass", freq: 6000, duration: 0.012, gain: 0.012 },
      ];
    case "menuSelect":
      return [
        { from: 640, to: 820, duration: 0.05, gain: 0.05 },
        { from: 1280, to: 1640, delay: 0.01, duration: 0.04, gain: 0.018 },
      ];
    // A rising third then fifth: the action went through.
    case "confirm":
      return [
        { from: 523, to: 659, duration: 0.07, gain: 0.048 },
        { from: 784, to: 988, delay: 0.045, duration: 0.09, gain: 0.04 },
      ];
    // Low and dull, so a destructive press never sounds like a happy one.
    case "danger":
      return [
        { from: 300, to: 190, duration: 0.11, gain: 0.06, wave: "triangle" },
        { noise: "bandpass", freq: 700, q: 1, duration: 0.06, gain: 0.025 },
      ];
    // The same note twice, the second a touch brighter: a copy of a thing.
    case "duplicate":
      return [
        { from: 740, duration: 0.045, gain: 0.05 },
        { from: 1110, duration: 0.03, gain: 0.012 },
        { from: 740, to: 770, delay: 0.065, duration: 0.055, gain: 0.05 },
        { from: 1110, to: 1150, delay: 0.065, duration: 0.045, gain: 0.018 },
      ];
    case "copy":
      return [
        { from: 1320, to: 1400, duration: 0.03, gain: 0.032 },
        { from: 1760, to: 1860, delay: 0.035, duration: 0.035, gain: 0.028 },
      ];
    // A soft drop into place.
    case "paste":
      return [
        { from: 360, to: 560, duration: 0.06, gain: 0.055 },
        { noise: "bandpass", freq: 2500, q: 1.2, duration: 0.015, gain: 0.02 },
      ];
    case "cut":
      return [
        { noise: "bandpass", freq: 3200, q: 2, duration: 0.03, gain: 0.035 },
        { from: 900, to: 500, delay: 0.01, duration: 0.05, gain: 0.035 },
      ];
    // A soft key: a low thump under a short click, four voicings so a word
    // never sounds like one sample repeated.
    case "keyPress": {
      const voice = Math.floor(Math.random() * 4);
      return [
        { from: 168 + voice * 14, to: 118 + voice * 10, duration: 0.03, gain: 0.05 },
        { noise: "bandpass", freq: 2600 + voice * 350, q: 1.4, duration: 0.016, gain: 0.045 },
      ];
    }
    case "keyCaps":
      return [
        { from: 150, to: 104, duration: 0.04, gain: 0.056 },
        { noise: "bandpass", freq: 2200, q: 1.2, duration: 0.02, gain: 0.05 },
      ];
    case "keyDelete":
      return [
        { from: 420, to: 300, duration: 0.045, gain: 0.034, wave: "triangle" },
        { noise: "bandpass", freq: 1500, q: 1.2, duration: 0.02, gain: 0.04 },
      ];
    case "keyConfirm":
      return [
        { from: 190, to: 130, duration: 0.035, gain: 0.05 },
        { noise: "bandpass", freq: 2800, q: 1.4, duration: 0.015, gain: 0.04 },
        { from: 880, delay: 0.015, duration: 0.14, gain: 0.03 },
        { from: 1320, delay: 0.03, duration: 0.12, gain: 0.018 },
      ];
    case "keyMove":
      return [
        { noise: "highpass", freq: 5000, duration: 0.008, gain: 0.02 },
        { from: 2000, to: 1900, duration: 0.012, gain: 0.008 },
      ];
    // Climbs with how much of the text is selected, as osu!lazer's does.
    case "keySelect":
      return [{ from: 700 + value * 400, duration: 0.03, gain: 0.03 }];
    case "keySelectAll":
      return [{ from: 600, to: 1100, duration: 0.07, gain: 0.04 }];
    // Up to an octave higher and louder as the hold fills.
    case "holdTick":
      return [
        { from: 440 * (1 + value), to: 450 * (1 + value), duration: 0.03, gain: 0.02 + 0.05 * value, wave: "triangle" },
      ];
    case "holdConfirm":
      return [
        { from: 880, to: 440, duration: 0.12, gain: 0.05, wave: "triangle" },
        { from: 220, to: 110, duration: 0.16, gain: 0.07 },
        { noise: "bandpass", freq: 900, q: 0.7, duration: 0.14, gain: 0.04 },
      ];
  }
}

function synth(name: SynthSound, value = 0.5): void {
  const ctx = context();
  if (!ctx) return;
  const at = ctx.currentTime;
  // Tiny pitch drift keeps dense UI work from turning into one rigid sample.
  const pitch = 0.98 + Math.random() * 0.04;
  const scale = VOLUME[name] / 0.2;
  for (const layer of layers(name, Math.max(0, Math.min(1, value)))) {
    if ("noise" in layer) burst(ctx, at, { ...layer, gain: layer.gain * scale }, pitch);
    else tone(ctx, at, { ...layer, gain: layer.gain * scale }, pitch);
  }
}

/** The pitched tick for the shared Slider (Controls.tsx). It is not a native
 *  range input, so the input listener below never hears it. */
export function playSliderTick(normalized: number): void {
  const now = performance.now();
  if (now - lastSliderAt < 30) return;
  lastSliderAt = now;
  playUiSound("slider", normalized);
}

export function preloadUiSounds(): void {
  for (const name of Object.keys(FILES) as SampleSound[]) template(name)?.load();
}

export function playUiSound(name: UiSound, value?: number): void {
  if (!enabled || masterVolume <= 0) return;
  if (!isSampleSound(name)) {
    synth(name, value);
    return;
  }
  const base = template(name);
  if (!base) return;
  const node = base.cloneNode(true) as HTMLAudioElement;
  node.volume = Math.min(1, VOLUME[name] * masterVolume);
  node.playbackRate = 0.985 + Math.random() * 0.03;
  void node.play().catch(() => {});
}

const INTERACTIVE =
  'button:not(:disabled), [role="button"], [role="switch"], a[href], input:not([type="hidden"]):not(:disabled), select:not(:disabled), summary, [tabindex="0"]:not(canvas), label:has(input[type="file"])';

function interactiveTarget(target: EventTarget | null): HTMLElement | null {
  const element =
    target instanceof Element ? target.closest<HTMLElement>(INTERACTIVE) : null;
  return element && !element.closest("[data-no-uisound]") ? element : null;
}

/**
 * The sound a click on `hit` plays: one named on it (or around it) with
 * data-sound, "none" for silence, else one chosen by what the control is.
 */
export function clickSoundFor(hit: HTMLElement): UiSound | null {
  const named = hit.closest<HTMLElement>("[data-sound]")?.dataset.sound;
  if (named === "none") return null;
  if (named && isUiSound(named)) return named;
  const role = hit.getAttribute("role");
  if (role === "switch") return hit.getAttribute("aria-checked") === "true" ? "toggleOff" : "toggleOn";
  if (role === "tab" || hit.hasAttribute("data-segment")) return "tab";
  if (role === "menuitem") return "menuSelect";
  if (hit.classList.contains("ui-btn-danger")) return "danger";
  if (hit.classList.contains("ui-btn-accent")) return "confirm";
  return "click";
}

const TEXT_INPUTS = new Set(["text", "search", "email", "url", "tel", "password", "number"]);

function textField(target: EventTarget | null): HTMLInputElement | HTMLTextAreaElement | null {
  const field =
    target instanceof HTMLTextAreaElement ||
    (target instanceof HTMLInputElement && TEXT_INPUTS.has(target.type))
      ? target
      : null;
  if (!field || field.readOnly || field.closest("[data-no-uisound]")) return null;
  return field;
}

function playTyping(name: UiSound, value?: number): void {
  const now = performance.now();
  if (now - lastTypingAt < 15) return;
  lastTypingAt = now;
  playUiSound(name, value);
}

const CARET_KEYS = new Set(["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End", "PageUp", "PageDown"]);

/** Installs the interaction-wide sound layer once at the application root. */
export function installUiSoundInteractions(root: Window = window): () => void {
  const rangeValues = new WeakMap<HTMLInputElement, number>();
  const onPointerOver = (event: PointerEvent) => {
    if (event.pointerType === "touch") return;
    const hit = interactiveTarget(event.target);
    if (!hit) return;
    const previous = interactiveTarget(event.relatedTarget);
    if (previous === hit) return;
    const now = performance.now();
    if (now - lastHoverAt < 28) return;
    lastHoverAt = now;
    playUiSound("hover");
  };
  const onClick = (event: MouseEvent) => {
    const hit = interactiveTarget(event.target);
    if (!hit) return;
    // Clicking into a text field is where typing starts, not a press.
    if (textField(hit)) return;
    const sound = clickSoundFor(hit);
    if (sound) playUiSound(sound);
    if (hit.hasAttribute("aria-haspopup")) {
      window.setTimeout(() => {
        if (hit.getAttribute("aria-expanded") === "true") playUiSound("open");
      }, 0);
    }
  };
  const onInput = (event: Event) => {
    const input = event.target;
    const field = textField(input);
    if (field && event instanceof InputEvent) {
      const type = event.inputType;
      if (type.startsWith("delete")) playTyping("keyDelete");
      else if (type.startsWith("insert")) {
        // Capitals get their own key, except in a password, where that would tell.
        const caps = field.type !== "password" && /\p{Lu}/u.test(event.data ?? "");
        playTyping(caps ? "keyCaps" : "keyPress");
      }
      return;
    }
    if (!(input instanceof HTMLInputElement) || input.type !== "range") return;
    const now = performance.now();
    if (now - lastSliderAt < 30) return;
    const min = Number(input.min || 0);
    const max = Number(input.max || 100);
    const value = Number(input.value);
    const normalized = max > min ? (value - min) / (max - min) : 0.5;
    const notch = Math.round(normalized * 100);
    if (rangeValues.get(input) === notch) return;
    rangeValues.set(input, notch);
    lastSliderAt = now;
    playUiSound("slider", normalized);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const field = textField(event.target);
    if (!field || event.isComposing) return;
    const modifier = event.ctrlKey || event.metaKey;
    if (event.key === "Enter") {
      // In a text area Enter is a new line, which the input listener hears.
      if (field instanceof HTMLInputElement || modifier) playTyping("keyConfirm");
    } else if (modifier && event.key.toLowerCase() === "a") {
      playTyping("keySelectAll");
    } else if (CARET_KEYS.has(event.key) && !event.altKey) {
      if (!event.shiftKey) {
        playTyping("keyMove");
        return;
      }
      // Read the selection once the key has moved it.
      window.setTimeout(() => {
        const length = field.value.length;
        const selected = Math.abs((field.selectionEnd ?? 0) - (field.selectionStart ?? 0));
        playTyping("keySelect", length > 0 ? selected / length : 0);
      }, 0);
    }
  };
  root.addEventListener("pointerover", onPointerOver, true);
  root.addEventListener("click", onClick, true);
  root.addEventListener("input", onInput, true);
  root.addEventListener("keydown", onKeyDown, true);
  return () => {
    root.removeEventListener("pointerover", onPointerOver, true);
    root.removeEventListener("click", onClick, true);
    root.removeEventListener("input", onInput, true);
    root.removeEventListener("keydown", onKeyDown, true);
  };
}
