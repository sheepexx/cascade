import { parseOsuTimestamp, type OsuTimestamp } from "./osuTimestamp";

export type CommentReference = {
  start: number;
  end: number;
  label: string;
  timestamp: OsuTimestamp;
};

const pair = String.raw`\d+\|\d+`;
const noteSet = `${pair}(?:[ \\t]*,[ \\t]*${pair})*`;
const selection = `\\((?:${noteSet}|\\d+(?:[ \\t]*,[ \\t]*\\d+)*)\\)`;
const clock = String.raw`\d{2,}:[0-5]\d[:.]\d{3}`;
const timestamp = `${clock}(?:[ \\t]*${selection})?`;
// Consume other URLs as a whole, so a time in an ordinary URL stays plain text.
// This scanner is separate from the intentionally start-anchored paste parser.
const references = new RegExp(`[a-z][a-z\\d+.-]*:\\/\\/[^\\s<>]+|${timestamp}|\\(${noteSet}\\)|${noteSet}`, "gi");
const trailingSelection = new RegExp(`^[ \\t]+${selection}`);
const timestampLabel = new RegExp(`^${timestamp}`);

/** Locate every reference without changing the stored comment or interpreting HTML. */
export function commentReferences(body: string): CommentReference[] {
  const found: CommentReference[] = [];
  const scanner = new RegExp(references);
  for (let match = scanner.exec(body); match; match = scanner.exec(body)) {
    const start = match.index;
    let text = match[0];
    let end = start + text.length;
    // Reject fragments of identifiers, invalid times, paths and malformed pairs.
    if (/[\w:/|.%+-]/.test(body[start - 1] ?? "") || /[\w:|.%]/.test(body[end] ?? "")) continue;

    let stamp: OsuTimestamp | null;
    let label = text;
    if (/^[a-z][a-z\d+.-]*:\/\//i.test(text)) {
      if (!/^osu:\/\/edit\//i.test(text)) continue;
      // Stable links may contain literal spaces; Cascade copies encoded ones.
      const suffix = body.slice(end).match(trailingSelection)?.[0];
      if (suffix) {
        text += suffix;
      }
      try {
        const payload = text.slice("osu://edit/".length);
        const decoded = decodeURIComponent(payload);
        const parsedLabel = decoded.match(timestampLabel)?.[0];
        if (!parsedLabel) continue;
        label = parsedLabel;
        // The reference grammar is ASCII: each literal character or %HH triplet
        // contributes one character. Preserve punctuation/prose after the link.
        let rawLength = 0;
        for (let index = 0; index < label.length; index++) rawLength += payload[rawLength] === "%" ? 3 : 1;
        end = start + "osu://edit/".length + rawLength;
        scanner.lastIndex = end;
        stamp = parseOsuTimestamp(label);
      } catch {
        continue;
      }
    } else if (text.includes(":")) {
      stamp = parseOsuTimestamp(text);
    } else {
      // A note collection without a clock seeks to its earliest named note.
      const list = text.replace(/^\(|\)$/g, "");
      stamp = parseOsuTimestamp(`00:00:000 (${list})`);
      if (!stamp?.notes.length) continue;
      stamp.time = stamp.notes.reduce((earliest, note) => Math.min(earliest, note.time), Infinity);
    }
    if (!stamp || !Number.isSafeInteger(stamp.time) || stamp.time < 0 ||
      stamp.notes.some(note => !Number.isSafeInteger(note.time) || !Number.isSafeInteger(note.column))) continue;
    found.push({ start, end, label, timestamp: stamp });
  }
  return found;
}
