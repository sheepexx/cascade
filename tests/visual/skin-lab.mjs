// Renders the skin lab's fixed scenes for a set of skins and saves
// screenshots, for comparing against osu!stable by eye or pixel diff.
//
//   node tests/visual/skin-lab.mjs <out-dir> <skin.osk>...
//
// Needs the dev server (npm run dev) and playwright-core with a Chromium
// browser (system Edge by default; set SKIN_LAB_CHANNEL to change it).
// Each skin is rendered at 1920x1080, 1024x768 and 2560x1080, upright and
// upside down, plus its ranking screen.
import { chromium } from "playwright-core";
import { readFileSync, mkdirSync } from "node:fs";
import { basename, join } from "node:path";

const [outDir, ...skins] = process.argv.slice(2);
if (!outDir || !skins.length) {
  console.error("usage: node tests/visual/skin-lab.mjs <out-dir> <skin.osk>...");
  process.exit(1);
}
mkdirSync(outDir, { recursive: true });
const base = process.env.SKIN_LAB_URL ?? "http://localhost:5173/tests/visual/skin-lab.html";
const browser = await chromium.launch({
  channel: process.env.SKIN_LAB_CHANNEL ?? "msedge",
  headless: true,
});

const views = [
  { name: "1080p", width: 1920, height: 1080 },
  { name: "4x3", width: 1024, height: 768 },
  { name: "ultrawide", width: 2560, height: 1080 },
];

for (const file of skins) {
  const body = readFileSync(file);
  const name = basename(file, ".osk").replace(/[^\w-]+/g, "_");
  const keys = (process.env.SKIN_LAB_KEYS ?? "4").split(",");
  const jobs = [];
  for (const key of keys) {
    for (const view of views) {
      jobs.push({ scene: "gameplay", view, up: "0", key, backdrop: "checker" });
    }
    jobs.push({ scene: "gameplay", view: views[0], up: "1", key, backdrop: "checker" });
    jobs.push({ scene: "gameplay", view: views[0], up: "0", key, backdrop: "black" });
  }
  jobs.push({ scene: "results", view: views[0], up: "0", key: keys[0], backdrop: "black" });
  jobs.push({ scene: "results", view: views[1], up: "0", key: keys[0], backdrop: "black" });

  for (const job of jobs) {
    const context = await browser.newContext({
      viewport: { width: job.view.width, height: job.view.height },
      locale: "en-US",
      reducedMotion: "reduce",
    });
    const page = await context.newPage();
    // The skin is served to the page rather than passed in, so any size works.
    await page.route("**/__skin.osk", (route) =>
      route.fulfill({ body, contentType: "application/octet-stream" }),
    );
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const url = `${base}?scene=${job.scene}&keys=${job.key}&up=${job.up}&backdrop=${job.backdrop}`;
    await page.goto(url);
    await page.waitForFunction(() => typeof window.__loadSkin === "function");
    await page.evaluate((n) => window.__loadSkin("/__skin.osk", n), basename(file));
    await page.waitForFunction(() => window.__ready === true, null, { timeout: 30000 });
    const shot = join(
      outDir,
      `${name}-${job.scene}-${job.key}k-${job.view.name}${job.up === "1" ? "-up" : ""}-${job.backdrop}.png`,
    );
    await page.screenshot({ path: shot });
    console.log(errors.length ? `ERRORS ${shot}: ${errors.join("; ")}` : shot);
    await context.close();
  }
}
await browser.close();
