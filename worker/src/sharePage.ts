/** What a shared map's page needs to describe itself to search engines and link previews. */
export type SharedMapSummary = {
  title: string;
  artist: string;
  creator: string;
  key_counts: number[] | null;
  star_rating: number | string | null;
  length_ms: number | null;
  bpm: number | string | null;
};

/** Bing flags descriptions shorter than this as too thin to explain the page. */
export const DESCRIPTION_MIN = 120;
/** Past this, search results cut the description off. */
export const DESCRIPTION_MAX = 160;

// Longest first: the fullest one that still fits is used.
const ENDINGS = [
  "Watch it autoplay with osu! skins, playtest it or download the .osz free in your browser with Cascade, the online osu!mania editor.",
  "Watch it autoplay with osu! skins, playtest it or download the .osz free in your browser with Cascade.",
  "Watch it autoplay, playtest it or download the .osz free with Cascade.",
  "Play it or download the .osz with Cascade.",
];

/** The map's stats as a short list: "4K/7K", "★ 3.20", "180 BPM", "2:15". */
export function sharedMapStats(map: SharedMapSummary): string[] {
  const bits: string[] = [];
  if (map.key_counts?.length) bits.push(map.key_counts.map((k) => `${k}K`).join("/"));
  const star = map.star_rating == null ? null : Number(map.star_rating);
  if (star != null && Number.isFinite(star) && star > 0) bits.push(`★ ${star.toFixed(2)}`);
  const bpm = map.bpm == null ? null : Number(map.bpm);
  if (bpm != null && Number.isFinite(bpm) && bpm > 0) bits.push(`${Math.round(bpm)} BPM`);
  if (map.length_ms) {
    const total = Math.round(map.length_ms / 1000);
    bits.push(`${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`);
  }
  return bits;
}

/**
 * "Artist - Title, an osu!mania map by Mapper (4K, ★ 3.20, 180 BPM, 2:15).
 * Watch it autoplay…", using the longest ending that keeps it within
 * DESCRIPTION_MAX, so a short title still gives a description long enough
 * to explain the page and a long one is not cut off.
 */
export function sharedMapDescription(map: SharedMapSummary): string {
  const name = `${map.artist ? `${map.artist} - ` : ""}${map.title}`;
  const stats = sharedMapStats(map);
  const lead = (withStats: boolean) =>
    `${name}, an osu!mania map${map.creator ? ` by ${map.creator}` : ""}${
      withStats && stats.length ? ` (${stats.join(", ")})` : ""
    }.`;
  const length = (text: string) => [...text].length;
  // A long title gives up the stats before the song's name is crowded out.
  for (const withStats of [true, false]) {
    for (const ending of ENDINGS) {
      const text = `${lead(withStats)} ${ending}`;
      if (length(text) <= DESCRIPTION_MAX) return text;
    }
  }
  return `${lead(false)} ${ENDINGS[ENDINGS.length - 1]}`;
}
