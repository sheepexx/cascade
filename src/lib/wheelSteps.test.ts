import { describe, expect, it } from "vitest";
import { createWheelStepper, isNotchedWheel, WHEEL_GESTURE_GAP_MS, type WheelInput } from "./wheelSteps";

const notch = (deltaY: number, timeStamp: number): WheelInput => ({
  deltaY,
  deltaMode: 0,
  timeStamp,
  wheelDeltaY: deltaY > 0 ? -120 : 120,
});

/** A MacBook trackpad as Chrome and Safari report it. */
const pad = (deltaY: number, timeStamp: number): WheelInput => ({
  deltaY,
  deltaMode: 0,
  timeStamp,
  wheelDeltaY: -3 * deltaY,
});

/** A swipe: `count` events of `deltaY` pixels, one a frame. */
function swipe(deltaY: number, count: number, start = 0): WheelInput[] {
  return Array.from({ length: count }, (_, i) => pad(deltaY, start + i * 16));
}

describe("isNotchedWheel", () => {
  it("tells a wheel notch from a trackpad", () => {
    expect(isNotchedWheel(notch(100, 0))).toBe(true);
    expect(isNotchedWheel({ deltaY: 4, deltaMode: 0, timeStamp: 0, wheelDeltaY: -120 })).toBe(true);
    expect(isNotchedWheel(pad(7, 0))).toBe(false);
    expect(isNotchedWheel(pad(-40, 0))).toBe(false);
  });

  it("reads Firefox's lines and pages as notches and bare pixels as a trackpad", () => {
    expect(isNotchedWheel({ deltaY: 3, deltaMode: 1, timeStamp: 0 })).toBe(true);
    expect(isNotchedWheel({ deltaY: 1, deltaMode: 2, timeStamp: 0 })).toBe(true);
    expect(isNotchedWheel({ deltaY: 12, deltaMode: 0, timeStamp: 0 })).toBe(false);
  });
});

describe("createWheelStepper", () => {
  it("moves one step per notch however fast the wheel turns", () => {
    const stepper = createWheelStepper();
    const steps = [0, 30, 60, 90].map((t) => stepper.take(notch(100, t), 50));
    expect(steps).toEqual([1, 1, 1, 1]);
    expect(stepper.take(notch(-100, 120), 50)).toBe(-1);
  });

  it("turns a trackpad swipe into steps by distance, not by event count", () => {
    const stepper = createWheelStepper();
    // 100 events of 30px: 3000px, a hard flick with its momentum.
    const total = swipe(30, 100).reduce((sum, e) => sum + stepper.take(e, 50), 0);
    expect(total).toBe(1 + Math.trunc((99 * 30) / 50));
    expect(total).toBeLessThan(100);
  });

  it("still answers a light touch with one step", () => {
    const stepper = createWheelStepper();
    const total = swipe(-2, 5).reduce((sum, e) => sum + stepper.take(e, 50), 0);
    expect(total).toBe(-1);
  });

  it("starts over after a pause or a change of direction", () => {
    const stepper = createWheelStepper();
    for (const e of swipe(20, 2)) stepper.take(e, 50);
    expect(stepper.take(pad(-5, 40), 50)).toBe(-1);
    expect(stepper.take(pad(-5, 40 + WHEEL_GESTURE_GAP_MS + 1), 50)).toBe(-1);
  });

  it("keeps a volume ring from running to the end on one swipe", () => {
    const stepper = createWheelStepper();
    // A small 300px swipe: a step at the start and one per 50px after it.
    const total = swipe(10, 30).reduce((sum, e) => sum + stepper.take(e, 50), 0);
    expect(total).toBe(1 + Math.trunc((29 * 10) / 50));
  });
});
