/**
 * The skin lab: renders fixed gameplay and ranking-screen states with any
 * skin, for screenshots that can be compared run to run and against osu!.
 * Served by the dev server only (http://localhost:5173/tests/visual/skin-lab.html);
 * driven by tests/visual/skin-lab.mjs.
 *
 * URL parameters: scene=gameplay|results, keys, up=1 for upside down,
 * backdrop=checker|black (a checker shows any unintended opaque pixels).
 * The skin is handed in by calling window.__loadSkin(url, name).
 */
import { createRoot } from "react-dom/client";
import "../../src/index.css";
import { importOsk, keymodeSkin } from "../../src/lib/skinImport";
import { ManiaSkinRenderer } from "../../src/lib/skin/maniaRenderer";
import { ManiaSkinHud } from "../../src/lib/skin/maniaHud";
import { osuStageLayout, type ManiaStageLayout } from "../../src/lib/skin/layout";
import { SkinnedResults } from "../../src/components/SkinnedResults";
import { LocaleProvider } from "../../src/lib/i18n";
import { emptyJudgementCounts, type PlaytestState } from "../../src/lib/playtestJudgements";
import type { LoadedSkin } from "../../src/types";

declare global {
  interface Window {
    __loadSkin: (url: string, name: string) => Promise<void>;
    __ready?: boolean;
  }
}

const params = new URLSearchParams(location.search);
const scene = params.get("scene") ?? "gameplay";
const keys = Number(params.get("keys") ?? 4);
const upsideDown = params.get("up") === "1";
const backdrop = params.get("backdrop") ?? "checker";

/** The fixed moment drawn: hold 1 is held, hold 3 was dropped. */
const NOW = 10_000;
const SCROLL_MS = 600; // a note takes this long from the top of the screen to the line

function stateFor(): PlaytestState {
  const judgements = { ...emptyJudgementCounts(), max: 812, "300": 143, "200": 21, "100": 6, "50": 2, miss: 3 };
  return {
    active: true,
    startTime: 0,
    score: 962_345,
    combo: 128,
    maxCombo: 402,
    accuracy: 97.64,
    unstableRate: 82,
    judgements,
    hitResults: [{ noteId: "x", column: 2, time: NOW - 30, hitError: 4, judgement: "max", part: "rice" }],
    judgedCount: 987,
    meanError: 1,
    currentHealth: 0.82,
  };
}

function drawBackdrop(ctx: CanvasRenderingContext2D, w: number, h: number) {
  if (backdrop === "black") {
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, w, h);
    return;
  }
  // A coloured checker: any pixel the skin did not mean to cover shows it.
  const size = 32;
  for (let y = 0; y < h; y += size) {
    for (let x = 0; x < w; x += size) {
      ctx.fillStyle = ((x + y) / size) % 2 === 0 ? "#3a5a8c" : "#8c3a6e";
      ctx.fillRect(x, y, size, size);
    }
  }
}

async function drawGameplay(skin: LoadedSkin, canvas: HTMLCanvasElement) {
  const mode = keymodeSkin(skin, keys);
  const renderer = new ManiaSkinRenderer(mode.assets, mode.textures);
  const hud = new ManiaSkinHud(mode.assets, mode.textures);
  await renderer.ready;
  const w = window.innerWidth;
  const h = window.innerHeight;
  const dpr = window.devicePixelRatio || 1;
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  const ctx = canvas.getContext("2d")!;
  ctx.scale(dpr, dpr);
  drawBackdrop(ctx, w, h);
  const layout: ManiaStageLayout = osuStageLayout(mode.assets.config, w, h, upsideDown);
  const distance = upsideDown ? h - layout.hitY : layout.hitY;
  const yAt = (time: number) =>
    layout.hitY + (upsideDown ? 1 : -1) * ((time - NOW) / SCROLL_MS) * distance;

  const pressed = new Set([1 % keys]);
  const now = 5000;
  // Press column 1 long enough ago that its light is fully on.
  renderer.updatePressed(now - 500, (c) => pressed.has(c));
  renderer.updatePressed(now, (c) => pressed.has(c));

  renderer.drawStageBackground(ctx, layout);
  for (const t of [NOW - 400, NOW + 200, NOW + 800]) renderer.drawBarline(ctx, layout, yAt(t));
  renderer.drawStageLights(ctx, layout, now);
  if (mode.assets.config.keysUnderNotes) renderer.drawKeys(ctx, layout, now);

  // Rice notes across the columns, one sitting on the line.
  const rice: [number, number][] = [
    [0, NOW + 120],
    [2 % keys, NOW],
    [3 % keys, NOW + 260],
    [0, NOW + 420],
    [2 % keys, NOW + 500],
  ];
  for (const [column, time] of rice) renderer.drawNote(ctx, layout, column, yAt(time), now);
  // A held hold pinned to the line, a hold on its way and a dropped one.
  const holding = new Array<boolean>(keys).fill(false);
  holding[1 % keys] = true;
  renderer.updateHolding(now - 400, (c) => holding[c]);
  renderer.drawHold(ctx, layout, { column: 1 % keys, headY: layout.hitY, tailY: yAt(NOW + 330), holding: true, dimmed: false }, now);
  renderer.drawHold(ctx, layout, { column: 3 % keys, headY: yAt(NOW + 340), tailY: yAt(NOW + 560), holding: false, dimmed: false }, now);
  if (keys > 4) {
    renderer.drawHold(ctx, layout, { column: 4, headY: yAt(NOW - 60), tailY: yAt(NOW + 300), holding: false, dimmed: true }, now);
  }
  if (!mode.assets.config.keysUnderNotes) renderer.drawKeys(ctx, layout, now);
  renderer.triggerHit(2 % keys, now - 40);
  renderer.drawLighting(ctx, layout, now);
  renderer.drawStageForeground(ctx, layout, now);

  const state = stateFor();
  hud.update(now - 100, { state: { ...state, judgedCount: 986, combo: 127 }, holding: true });
  hud.update(now - 60, { state, holding: true });
  hud.drawHealth(ctx, layout);
  hud.drawJudgement(ctx, layout, now);
  hud.drawCombo(ctx, layout, now + 400, true);
  hud.drawScore(ctx, w, h, state.accuracy);
}

function Results({ skin }: { skin: LoadedSkin }) {
  return (
    <LocaleProvider>
      <div style={{ position: "relative", width: "100vw", height: "100vh" }}>
        <SkinnedResults
          skin={skin}
          state={stateFor()}
          healthHistory={Array.from({ length: 400 }, (_, i) => ({
            time: i * 250,
            health: Math.max(0, Math.min(1, 0.75 + 0.25 * Math.sin(i / 17) - (i > 300 && i < 340 ? 0.4 : 0))),
          }))}
          beatmap={{ artist: "Artist", title: "Song Title", difficulty: "Hard", creator: "Mapper" }}
          player={null}
          backgroundUrl={null}
          rate={1}
          onRetry={() => {}}
          onBack={() => {}}
        />
      </div>
    </LocaleProvider>
  );
}

/**
 * Draws a dense chart many times and reports the average frame cost: every
 * column full of notes and long holds, the worst a skin's renderer meets.
 */
async function bench(skin: LoadedSkin, canvas: HTMLCanvasElement, frames: number) {
  const mode = keymodeSkin(skin, keys);
  const renderer = new ManiaSkinRenderer(mode.assets, mode.textures);
  await renderer.ready;
  const w = window.innerWidth;
  const h = window.innerHeight;
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  const layout = osuStageLayout(mode.assets.config, w, h, false);
  const notes: { column: number; y: number }[] = [];
  const holds: { column: number; head: number; tail: number }[] = [];
  for (let c = 0; c < keys; c++) {
    for (let y = layout.hitY; y > 0; y -= 40) notes.push({ column: c, y });
    for (let y = layout.hitY; y > 0; y -= 400) holds.push({ column: c, head: y, tail: y - 300 });
  }
  // ?skip=stage,lights,notes,holds,keys,lighting,foreground leaves layers out, to find what costs.
  const skip = new Set((params.get("skip") ?? "").split(","));
  if (skip.has("tint")) {
    // Draws every tinted texture untinted, to measure what tinting costs.
    (mode.textures as unknown as { tinted: (t: { strips: { source: CanvasImageSource }[] }) => CanvasImageSource }).tinted =
      (t) => t.strips[0].source;
  }
  const frame = (f: number) => {
    const now = f * 16;
    ctx.clearRect(0, 0, w, h);
    renderer.updatePressed(now, (c) => (c + f) % 3 === 0);
    if (!skip.has("stage")) renderer.drawStageBackground(ctx, layout);
    if (!skip.has("lights")) renderer.drawStageLights(ctx, layout, now);
    if (!skip.has("notes")) for (const n of notes) renderer.drawNote(ctx, layout, n.column, n.y - (f % 40), now);
    if (!skip.has("holds")) {
      for (const hold of holds) {
        renderer.drawHold(ctx, layout, { column: hold.column, headY: hold.head, tailY: hold.tail, holding: false, dimmed: false }, now);
      }
    }
    if (!skip.has("keys")) renderer.drawKeys(ctx, layout, now);
    if (!skip.has("lighting")) renderer.drawLighting(ctx, layout, now);
    if (!skip.has("foreground")) renderer.drawStageForeground(ctx, layout, now);
  };
  // A second of warm-up, as a run gets before its first note: caches fill
  // and asynchronous snapshots land.
  for (let f = 0; f < 60; f++) frame(f);
  await new Promise((resolve) => setTimeout(resolve, 1000));
  const start = performance.now();
  for (let f = 0; f < frames; f++) frame(f);
  // Wait for the GPU to finish what was queued.
  ctx.getImageData(0, 0, 1, 1);
  return { msPerFrame: (performance.now() - start) / frames, notes: notes.length, holds: holds.length };
}

window.__loadSkin = async (url, name) => {
  const blob = await (await fetch(url)).blob();
  const skin = await importOsk(blob, name);
  const root = document.getElementById("root")!;
  if (scene === "bench") {
    const canvas = document.createElement("canvas");
    root.appendChild(canvas);
    (window as unknown as { __bench: unknown }).__bench = await bench(skin, canvas, 300);
  } else if (scene === "results") {
    // The driver asks for reduced motion, which shows the screen's final state.
    createRoot(root).render(<Results skin={skin} />);
    await new Promise((r) => setTimeout(r, 1500));
  } else {
    const canvas = document.createElement("canvas");
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    canvas.style.display = "block";
    root.appendChild(canvas);
    await drawGameplay(skin, canvas);
  }
  window.__ready = true;
};
