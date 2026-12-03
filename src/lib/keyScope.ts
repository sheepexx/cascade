/**
 * Marks a part of the page that keeps the keyboard to itself, like the
 * comments panel: while focus is anywhere inside it, the editor's hotkeys
 * (Space to play, Delete, Ctrl+C on notes and the rest) leave the key alone.
 */
export const OWN_KEYS_ATTR = "data-own-keys";

export function inOwnKeyScope(target: EventTarget | null): boolean {
  return (
    typeof Element !== "undefined" &&
    target instanceof Element &&
    target.closest(`[${OWN_KEYS_ATTR}]`) !== null
  );
}
