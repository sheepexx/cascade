import { useCallback, useEffect, useMemo, useRef, useState } from "react";

/**
 * The keys held down, for the key overlay. Kept out of React state so a key
 * press does not re-render the editor that owns this hook; the overlay
 * subscribes on its own.
 */
export type HeldKeysStore = {
  subscribe(listener: () => void): () => void;
  getSnapshot(): ReadonlySet<string>;
};

function createHeldKeysStore(): HeldKeysStore & { set(next: ReadonlySet<string>): void } {
  let held: ReadonlySet<string> = new Set();
  const listeners = new Set<() => void>();
  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getSnapshot: () => held,
    set(next) {
      if (next.size === 0 && held.size === 0) return;
      held = next;
      for (const listener of listeners) listener();
    },
  };
}
import type { PlaytestKeybinds } from "../lib/playtestKeybinds";

export function isPlaytestTypingTarget(target: EventTarget | null): boolean {
  const element = target as HTMLElement | null;
  const tag = element?.tagName;
  return (
    tag === "INPUT" ||
    tag === "TEXTAREA" ||
    tag === "SELECT" ||
    !!element?.isContentEditable
  );
}

export function usePlaytestInput({
  active,
  paused,
  ended = false,
  keyCount,
  keybinds,
  quickRestartCode,
  scrollSpeedDownCode = "",
  scrollSpeedUpCode = "",
  onPress,
  onRelease,
  onPause,
  onRestart,
  onToggleAutoplay,
  onScrollSpeed,
}: {
  active: boolean;
  paused: boolean;
  /** The run is over and its results are up: Esc belongs to them. */
  ended?: boolean;
  keyCount: number;
  keybinds: PlaytestKeybinds;
  quickRestartCode: string;
  /** osu!'s in-game scroll speed keys (F3 and F4 by default). */
  scrollSpeedDownCode?: string;
  scrollSpeedUpCode?: string;
  /**
   * `stamp` is the event's timeStamp: when the browser saw the key, which can
   * be a frame or more before this handler gets to run.
   */
  onPress: (column: number, stamp: number) => void;
  onRelease: (column: number, stamp: number) => void;
  onPause: () => void;
  onRestart: () => void;
  onToggleAutoplay: () => void;
  onScrollSpeed?: (direction: 1 | -1) => void;
}) {
  const [heldKeys] = useState(createHeldKeysStore);
  const heldRef = useRef<Set<string>>(new Set());
  const pressedColumnsRef = useRef<Set<number>>(new Set());
  const touchesRef = useRef(new Map<number, number>());

  const codeToColumn = useMemo(() => {
    const map = new Map<string, number>();
    const keys = keybinds[keyCount] ?? [];
    keys.forEach((code, column) => {
      if (code && !map.has(code)) map.set(code, column);
    });
    return map;
  }, [keybinds, keyCount]);

  const handlers = useRef({
    onPress,
    onRelease,
    onPause,
    onRestart,
    onToggleAutoplay,
    onScrollSpeed,
    paused,
    ended,
  });
  handlers.current = {
    onPress,
    onRelease,
    onPause,
    onRestart,
    onToggleAutoplay,
    onScrollSpeed,
    paused,
    ended,
  };

  const publishHeld = useCallback(() => {
    const codes = new Set(heldRef.current);
    for (const column of touchesRef.current.values()) codes.add(keybinds[keyCount]?.[column] || `Touch${column + 1}`);
    heldKeys.set(codes);
  }, [heldKeys, keybinds, keyCount]);
  const releaseTouch = useCallback((pointerId: number, stamp: number) => {
    const column = touchesRef.current.get(pointerId);
    if (column === undefined) return;
    touchesRef.current.delete(pointerId);
    const stillHeld = [...touchesRef.current.values()].includes(column) || [...heldRef.current].some(code => codeToColumn.get(code) === column);
    if (!stillHeld) {
      pressedColumnsRef.current.delete(column);
      if (!handlers.current.paused) handlers.current.onRelease(column, stamp);
    }
    publishHeld();
  }, [codeToColumn, publishHeld]);
  const pressTouch = useCallback((pointerId: number, column: number, stamp: number) => {
    if (!active || handlers.current.paused || column < 0 || column >= keyCount) return;
    if (touchesRef.current.get(pointerId) === column) return;
    releaseTouch(pointerId, stamp);
    const alreadyHeld = pressedColumnsRef.current.has(column);
    touchesRef.current.set(pointerId, column);
    pressedColumnsRef.current.add(column);
    if (!alreadyHeld) handlers.current.onPress(column, stamp);
    publishHeld();
  }, [active, keyCount, releaseTouch, publishHeld]);
  const clearInput = useCallback(() => {
    if (!handlers.current.paused) for (const column of pressedColumnsRef.current) handlers.current.onRelease(column, performance.now());
    touchesRef.current.clear();
    heldRef.current.clear();
    pressedColumnsRef.current.clear();
    heldKeys.set(new Set());
  }, [heldKeys]);
  useEffect(() => {
    if (!active || paused) clearInput();
  }, [active, paused, clearInput]);


  useEffect(() => {
    if (!active) {
      if (heldRef.current.size) {
        heldRef.current = new Set();
        pressedColumnsRef.current = new Set();
        heldKeys.set(new Set());
      }
      return;
    }

    const down = (e: KeyboardEvent) => {
      if (isPlaytestTypingTarget(e.target)) return;
      const h = handlers.current;
      if (e.key === "Escape") {
        // A finished run has nothing to pause; its results screen leaves on Esc.
        if (h.ended) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        h.onPause();
        return;
      }
      if (quickRestartCode && e.code === quickRestartCode) {
        e.preventDefault();
        e.stopImmediatePropagation();
        h.onRestart();
        return;
      }
      if (e.code === "Tab") {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (!e.repeat) h.onToggleAutoplay();
        return;
      }

      const column = codeToColumn.get(e.code);
      const speed =
        column !== undefined
          ? 0
          : e.code === scrollSpeedUpCode
            ? 1
            : e.code === scrollSpeedDownCode
              ? -1
              : 0;
      if (speed !== 0 && h.onScrollSpeed) {
        e.preventDefault();
        e.stopImmediatePropagation();
        h.onScrollSpeed(speed);
        return;
      }
      if (column === undefined) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (h.paused || e.repeat || heldRef.current.has(e.code)) return;
      const alreadyHeld = pressedColumnsRef.current.has(column);
      heldRef.current.add(e.code);
      pressedColumnsRef.current.add(column);
      if (!alreadyHeld) h.onPress(column, e.timeStamp);
      publishHeld();
    };

    const up = (e: KeyboardEvent) => {
      if (
        isPlaytestTypingTarget(e.target) &&
        !heldRef.current.has(e.code)
      ) {
        return;
      }
      const h = handlers.current;
      const column = codeToColumn.get(e.code);
      if (column === undefined) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (!heldRef.current.has(e.code)) return;
      heldRef.current.delete(e.code);
      let stillHeld = [...touchesRef.current.values()].includes(column);
      for (const code of heldRef.current) {
        if (codeToColumn.get(code) === column) {
          stillHeld = true;
          break;
        }
      }
      if (!stillHeld) pressedColumnsRef.current.delete(column);
      if (!h.paused && !stillHeld) h.onRelease(column, e.timeStamp);
      publishHeld();
    };

    const blur = () => {
      clearInput();
    };

    window.addEventListener("keydown", down, true);
    window.addEventListener("keyup", up, true);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", down, true);
      window.removeEventListener("keyup", up, true);
      window.removeEventListener("blur", blur);
    };
  }, [active, codeToColumn, heldKeys, quickRestartCode, scrollSpeedDownCode, scrollSpeedUpCode, clearInput, publishHeld]);

  return { heldKeys: heldKeys as HeldKeysStore, pressedColumnsRef, pressTouch, releaseTouch };
}
