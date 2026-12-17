/**
 * Whole steps out of wheel events, alike for a mouse wheel and a trackpad.
 *
 * A mouse wheel sends one event per notch, and Cascade moves one step (a snap,
 * five percent of volume, a zoom level) per notch. A trackpad, as on every
 * MacBook and on Windows precision touchpads, sends a stream of small pixel
 * deltas instead: 50 to 150 events for one swipe once its momentum is counted.
 * At one step per event a light swipe ran the playfield to the end of the map
 * and a brush of a volume ring set it to 0 or 100%. Smooth input is added up
 * here and pays out a step for every `stepPx` pixels the fingers travel, so a
 * swipe moves about as far as it would scroll a page.
 */

export type WheelInput = {
  deltaY: number;
  deltaMode: number;
  timeStamp: number;
  /** Chrome's and Safari's legacy delta: a multiple of ±120 for a wheel notch. */
  wheelDeltaY?: number;
};

const NOTCH = 120;

/** A pause this long between events starts a new gesture. */
export const WHEEL_GESTURE_GAP_MS = 220;

/** Whether an event is a mouse wheel notch rather than a trackpad's smooth scroll. */
export function isNotchedWheel(e: WheelInput): boolean {
  // Read the mode before the delta: Firefox reports a wheel in lines only to
  // a page that asks for the mode first.
  if (e.deltaMode !== 0) return true;
  const legacy = e.wheelDeltaY;
  if (typeof legacy !== "number" || legacy === 0) return false;
  // Chrome and Safari give a trackpad's legacy delta as exactly -3 times its
  // pixel delta, and a wheel's as whole notches.
  if (legacy === -3 * e.deltaY) return false;
  return Math.abs(legacy) % NOTCH === 0;
}

export type WheelStepper = {
  /**
   * Signed whole steps for one event, positive in the direction of a positive
   * `deltaY`. A notch is always one step. Smooth input gives a step as soon
   * as a gesture starts, so a light touch still answers, then one for every
   * `stepPx` pixels after it.
   */
  take(e: WheelInput, stepPx: number): number;
  reset(): void;
};

export function createWheelStepper(): WheelStepper {
  let carry = 0;
  let lastAt = Number.NEGATIVE_INFINITY;
  let lastSign = 0;
  return {
    take(e, stepPx) {
      const notched = isNotchedWheel(e);
      const delta = e.deltaY;
      if (!delta || !Number.isFinite(delta)) return 0;
      const sign = delta > 0 ? 1 : -1;
      const fresh =
        e.timeStamp - lastAt > WHEEL_GESTURE_GAP_MS || sign !== lastSign;
      lastAt = e.timeStamp;
      lastSign = sign;
      if (notched || fresh) {
        carry = 0;
        return sign;
      }
      const size = Math.max(1, stepPx);
      carry += delta;
      const steps = Math.trunc(carry / size);
      carry -= steps * size;
      return steps;
    },
    reset() {
      carry = 0;
      lastAt = Number.NEGATIVE_INFINITY;
      lastSign = 0;
    },
  };
}

/** The legacy delta, where the browser has it, for `WheelInput`. */
export function wheelInput(e: WheelEvent): WheelInput {
  const mode = e.deltaMode;
  const legacy = (e as WheelEvent & { wheelDeltaY?: unknown }).wheelDeltaY;
  return {
    deltaMode: mode,
    deltaY: e.deltaY,
    timeStamp: e.timeStamp,
    wheelDeltaY: typeof legacy === "number" ? legacy : undefined,
  };
}
