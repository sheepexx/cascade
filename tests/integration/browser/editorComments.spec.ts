import { expect, test, type Page } from "@playwright/test";

const cards = (page: Page) => page.locator("[data-editor-comment]:visible");

async function expectPacked(page: Page) {
  const boxes = await cards(page).evaluateAll(elements => elements.map(element => {
    const rect = element.getBoundingClientRect();
    return { x: rect.x, y: rect.y, bottom: rect.bottom, right: rect.right };
  }));
  expect(boxes.length).toBeGreaterThan(1);
  for (const a of boxes) for (const b of boxes) {
    if (a === b) continue;
    if (Math.abs(a.x - b.x) < 1 && a.y < b.y) expect(a.bottom).toBeLessThanOrEqual(b.y + 1);
  }
}

test("comments pack into both gutters, survive short scrolls and leave after scrolling away", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/?mode=editor-comments&styled=1");
  await expect(cards(page).first()).toBeVisible();
  await page.waitForTimeout(1000);
  await expectPacked(page);
  const ids = await cards(page).evaluateAll(elements => elements.map(element => element.getAttribute("data-editor-comment")));
  const first = cards(page).first();
  const id = await first.getAttribute("data-editor-comment");
  await first.getByRole("button", { name: /Open .*comment/ }).click();
  await expect(page.getByTestId("comment-open")).toHaveText(id!);
  for (let i = 0; i < 6; i++) {
    // Like the canvas, a card must consume the gesture before it reaches the page.
    const cancelled = await first.evaluate((card, deltaY) => {
      const event = new WheelEvent("wheel", { bubbles: true, cancelable: true, deltaY });
      card.dispatchEvent(event);
      return event.defaultPrevented;
    }, i % 2 ? -35 : 35);
    expect(cancelled).toBe(true);
    await page.waitForTimeout(35);
    if (i === 0) await expect(page.getByTestId("comment-time")).not.toHaveText("6000");
  }
  // A compact column can admit more comments in its free slots while the
  // original cards remain stable through small direction changes.
  await expect.poll(async () => {
    const visible = await cards(page).evaluateAll(elements => elements.map(element => element.getAttribute("data-editor-comment")));
    return ids.every(id => visible.includes(id));
  }).toBe(true);
  await page.waitForTimeout(700);
  await expectPacked(page);
  const beforeInsert = await first.boundingBox();
  await page.getByRole("button", { name: "Add earlier comment", exact: true }).click();
  await page.waitForTimeout(400);
  expect((await page.locator(`[data-editor-comment="${id}"]`).boundingBox())?.x).toBe(beforeInsert?.x);
  if (process.env.SCREENSHOTS) await page.screenshot({ path: `${process.env.SCREENSHOTS}/editor-comments.png` });
  const visibleMarkers = page.locator("[data-editor-comment-marker]:visible");
  await page.getByRole("button", { name: "Jump far", exact: true }).click();
  await expect(cards(page)).toHaveCount(0);
  await expect(visibleMarkers).toHaveCount(0);
  await expect(page.locator("[data-editor-comment]")).toHaveCount(0);
  await page.getByRole("button", { name: "Return", exact: true }).click();
  await expect(cards(page).first()).toBeVisible();
  await expect(visibleMarkers.first()).toBeAttached();
  await page.getByRole("button", { name: "Toggle upscroll", exact: true }).click();
  await page.waitForTimeout(800);
  await expectPacked(page);
  await page.getByRole("button", { name: "View comments for this difficulty", exact: true }).click();
  await expect(page.getByTestId("comment-open")).toHaveText("difficulty");
  await page.getByRole("button", { name: "Toggle zen", exact: true }).click();
  await expect(page.locator(".editor-comments")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("inline references seek and select exact notes without opening the comment", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/?mode=editor-comments&styled=1&references=1");
  const card = page.locator('[data-editor-comment="comment-0"]');
  const reference = card.getByRole("button", { name: "00:06:000 (6000|0,6250|2)", exact: true });
  await expect(reference).toBeVisible();
  await expect(reference).toHaveClass(/\btext-accent\b/);
  await expect(reference).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await reference.click();
  await expect(page.getByTestId("comment-time")).toHaveText("6000");
  await expect(page.getByTestId("comment-selection")).toHaveText("note-0,note-2");
  await expect(page.getByTestId("comment-open")).toBeEmpty();
  await page.getByRole("button", { name: "(6375|3,6125|1)", exact: true }).click();
  await expect(page.getByTestId("comment-time")).toHaveText("6125");
  await expect(page.getByTestId("comment-selection")).toHaveText("note-1,note-3");
  const plainTime = page.getByRole("button", { name: "00:07.000", exact: true });
  await plainTime.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("comment-time")).toHaveText("7000");
  await expect(page.getByTestId("comment-selection")).toHaveText("note-1,note-3");
  expect(await page.locator("button button").count()).toBe(0);
});

test("gutter comments use a neutral plate and resolve with a green status and chart anchor", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/?mode=editor-comments&styled=1&references=1");
  const card = page.locator('[data-editor-comment="comment-0"]');
  await expect(card).toBeVisible();
  const header = card.getByRole("button", { name: /^Open .*comment/ });
  await expect(card).toHaveCSS("border-left-width", "0px");
  await expect(header).toHaveAccessibleDescription("Problem");
  await expect(header.getByTitle("Problem")).toHaveCSS("color", "rgb(251, 113, 133)");
  await expect(page.locator('[data-editor-comment="comment-1"]').getByTitle("Praise")).toHaveCSS("color", "rgb(125, 211, 252)");
  await page.evaluate(() => document.documentElement.style.setProperty("--ink-900", "30 32 50"));
  await expect(card).toHaveCSS("background-color", "rgba(30, 32, 50, 0.9)");
  const canvas = page.getByLabel("Note editor", { exact: true });
  await canvas.evaluate((node) => {
    const element = node as HTMLCanvasElement;
    const ctx = element.getContext("2d")!;
    const stroke = ctx.stroke.bind(ctx);
    ctx.stroke = (path?: Path2D) => {
      if (ctx.strokeStyle === "#34d399") element.dataset.resolvedCommentStroke = "true";
      if (path) stroke(path);
      else stroke();
    };
  });
  await page.getByRole("button", { name: "Resolve first", exact: true }).click();
  await expect(header).toHaveAccessibleDescription("Resolved");
  await expect(header.getByTitle("Resolved")).toHaveCSS("color", "rgb(52, 211, 153)");
  await expect(canvas).toHaveAttribute("data-resolved-comment-stroke", "true");
  await expect(header.locator(".font-mono")).toHaveCSS("color", "rgb(52, 211, 153)");
  if (process.env.SCREENSHOTS) await page.screenshot({ path: `${process.env.SCREENSHOTS}/editor-comment-references.png` });
  await page.getByRole("button", { name: "Resolve first", exact: true }).click();
  await expect(header).toHaveAccessibleDescription("Problem");
  await expect(header.getByTitle("Problem")).toHaveCSS("color", "rgb(251, 113, 133)");
});

test("only overflowing comments show a chevron and long cards scroll without a scrollbar", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/?mode=editor-comments&styled=1&references=1");
  const card = page.locator('[data-editor-comment="comment-0"]');
  await expect(card).toBeVisible();
  await expect(card).toHaveCSS("height", "120px");
  await expect(card.locator("button[aria-expanded]")).toHaveCount(0);
  await page.getByRole("button", { name: "Long note reference", exact: true }).click();
  const reference = card.locator("[data-comment-reference]");
  await expect(reference).toBeVisible();
  const cardBox = (await card.boundingBox())!;
  const referenceBox = (await reference.boundingBox())!;
  expect(referenceBox.x + referenceBox.width).toBeLessThanOrEqual(cardBox.x + cardBox.width);
  const expand = card.getByRole("button", { name: "Read full comment", exact: true });
  await expect(expand).toHaveAttribute("aria-expanded", "false");
  await expect(expand).toHaveText("");
  await expand.click();
  const collapse = card.getByRole("button", { name: "Collapse", exact: true });
  await expect(collapse).toHaveAttribute("aria-expanded", "true");
  await expect.poll(async () => (await card.boundingBox())?.height ?? 0).toBeGreaterThan(cardBox.height + 100);
  expect((await card.boundingBox())?.x).toBe(cardBox.x);
  const content = card.locator(".overscroll-contain");
  await expect(content).toHaveCSS("scrollbar-width", "none");
  await expect(collapse.locator("svg")).toHaveClass(/rotate-180/);
  await content.hover();
  await page.mouse.wheel(0, 180);
  await expect.poll(() => content.evaluate(element => element.scrollTop)).toBeGreaterThan(0);
  await expect(page.getByTestId("comment-time")).toHaveText("6000");
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  await expectPacked(page);
  if (process.env.SCREENSHOTS) await page.screenshot({ path: `${process.env.SCREENSHOTS}/editor-comment-inline.png`, animations: "disabled" });
  await reference.click();
  await expect.poll(async () => (await page.getByTestId("comment-selection").textContent())?.split(",").length).toBe(30);
  await expect(page.getByTestId("comment-open")).toBeEmpty();
  await collapse.click();
  await expect(card.getByRole("button", { name: "Read full comment", exact: true })).toHaveAttribute("aria-expanded", "false");
  await expect.poll(async () => (await card.boundingBox())?.height ?? 0).toBeCloseTo(cardBox.height, 0);
});

test("larger cards keep their anchor order in dense comments while scrolling either way", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/?mode=editor-comments&styled=1&dense=1");
  await expect.poll(() => cards(page).count()).toBeGreaterThanOrEqual(8);
  const time = page.getByRole("spinbutton", { name: "Preview time" });
  for (const upscroll of [false, true]) {
    if (upscroll) await page.getByRole("button", { name: "Toggle upscroll", exact: true }).click();
    for (const ms of [6000, 5750, 6550, 6800, 6050]) {
      await time.fill(String(ms));
      const problems = await page.evaluate(async (upscroll) => {
        const failures: string[] = [];
        for (let frame = 0; frame < 8; frame++) {
          await new Promise(requestAnimationFrame);
          const columns = new Map<number, { y: number; bottom: number; index: number }[]>();
          for (const element of document.querySelectorAll<HTMLElement>("[data-editor-comment]")) {
            if (element.style.display === "none") continue;
            const { x, y, bottom } = element.getBoundingClientRect();
            const column = columns.get(x) ?? [];
            column.push({ y, bottom, index: Number(element.dataset.editorComment!.slice(6)) });
            columns.set(x, column);
          }
          for (const column of columns.values()) {
            column.sort((a, b) => a.y - b.y);
            for (let i = 1; i < column.length; i++) {
              const a = column[i - 1], b = column[i];
              if (a.bottom > b.y + 1 || (upscroll ? a.index > b.index : a.index < b.index)) failures.push(`${a.index},${b.index}`);
            }
          }
        }
        return failures;
      }, upscroll);
      expect(problems).toEqual([]);
    }
  }
});

test("a resident fades a short distance past either viewport edge", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/?mode=editor-comments&styled=1");
  await expect(cards(page).first()).toBeVisible();
  for (const upscroll of [false, true]) {
    if (upscroll) await page.getByRole("button", { name: "Toggle upscroll", exact: true }).click();
    await page.getByRole("button", { name: "Return", exact: true }).click();
    // The canvas publishes its projection on the next frame, after React
    // commits the time/direction controls used by this fixture.
    await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    const card = cards(page).first();
    await expect(card).toBeVisible();
    const id = await card.getAttribute("data-editor-comment");
    const resident = page.locator(`[data-editor-comment="${id}"]`);
    // Derive the actual canvas projection, so this also covers a differently
    // sized editor without duplicating its pixel-per-millisecond formula.
    const geometry = await page.locator(".editor-comments").evaluate((element, commentId) => {
      const top = element.getBoundingClientRect().top;
      const y = (id: string) => {
        const marker = element.querySelector(`[data-editor-comment-marker="${id}"]`);
        const rect = marker!.getBoundingClientRect();
        return rect.top + rect.height / 2 - top;
      };
      return { height: element.clientHeight, y: y(commentId!), scale: (y("comment-0") - y("comment-2")) / 250 };
    }, id);
    const seekOutside = async (distance: number) => {
      const y = upscroll ? -distance : geometry.height + distance;
      await page.getByRole("spinbutton", { name: "Preview time" }).fill(String(6000 + (y - geometry.y) / geometry.scale));
    };
    await seekOutside(88);
    await expect.poll(async () => Number(await resident.evaluate(element => getComputedStyle(element).opacity))).toBeCloseTo(0.5, 1);
    await seekOutside(140);
    await expect(resident).toBeHidden();
  }
});

test("narrow gutters preserve the notefield and reduced motion settles immediately", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 1000, height: 700 });
  await page.goto("/?mode=editor-comments&styled=1");
  await expect(cards(page).first()).toBeVisible();
  await expectPacked(page);
  await page.setViewportSize({ width: 600, height: 700 });
  await expect(cards(page)).toHaveCount(0);
  const marker = page.locator("[data-editor-comment-marker]:visible").first();
  await expect(marker).toBeVisible();
  await expect(page.getByRole("button", { name: "View comments for this difficulty", exact: true })).toBeVisible();
  await marker.dispatchEvent("click");
  await expect(page.getByTestId("comment-open")).toHaveText("comment-0");
});

test("comments leave the clipboard and pasteboard accessible as the gutter changes", async ({ page }) => {
  await page.addInitScript(() => {
    const entries = Array.from({ length: 5 }, (_, i) => ({
      id: String(i), kind: "notes", notes: [{ column: i % 4, startTime: 0 }],
    }));
    localStorage.setItem("mania-editor:clipboard", JSON.stringify({ entries, activeId: "0" }));
  });
  await page.setViewportSize({ width: 1000, height: 800 });
  await page.goto("/?mode=editor-comments&styled=1&dense=1&clipboard=1");
  const panel = page.locator(".float-chip").filter({ has: page.getByText("Clipboard", { exact: true }) });
  const rightCards = cards(page).filter({ hasText: "Aflocat" });
  await expect(panel).toBeVisible();
  await expect(rightCards.first()).toBeVisible();
  const clearance = () => panel.evaluate(clipboard => {
    const bounds = clipboard.getBoundingClientRect();
    const comments = document.querySelectorAll<HTMLElement>("[data-editor-comment]");
    const visible = [...comments].filter(card => card.offsetWidth > 0);
    return Math.min(...visible.map(card => {
      const rect = card.getBoundingClientRect();
      return Math.max(bounds.left - rect.right, rect.top - bounds.bottom);
    }));
  });
  await expect.poll(clearance).toBeGreaterThanOrEqual(7);
  const history = panel.getByTitle("Select this pattern, or drag it onto the playfield");
  await history.last().click();
  await expect(history.last()).toHaveClass(/ring-yellow/);
  // Changing the corner stack moves the clipboard without changing its content.
  await page.evaluate(() => document.documentElement.style.setProperty("--hud-top-right", "60px"));
  await expect.poll(async () => (await panel.boundingBox())!.y).toBeGreaterThanOrEqual(164);
  await expect.poll(clearance).toBeGreaterThanOrEqual(7);
  await expectPacked(page);
  if (process.env.SCREENSHOTS) await page.screenshot({ path: `${process.env.SCREENSHOTS}/editor-clipboard.png` });

  // The history can leave less than a card's height on the right.
  await page.setViewportSize({ width: 1000, height: 600 });
  await expect.poll(() => cards(page).evaluateAll(elements =>
    elements.every(card => card.getBoundingClientRect().right < window.innerWidth / 2),
  )).toBe(true);
  await expectPacked(page);

  // A wider gutter has space for both at the same height.
  await page.setViewportSize({ width: 1200, height: 800 });
  await expect.poll(() => rightCards.count()).toBeGreaterThanOrEqual(4);
  await expect.poll(clearance).toBeGreaterThanOrEqual(7);
  if (process.env.SCREENSHOTS) await page.screenshot({ path: `${process.env.SCREENSHOTS}/editor-clipboard-wide.png` });
  await panel.getByRole("button", { name: "Clear", exact: true }).click();
  await expect(panel).toHaveCount(0);
  await expect(rightCards.first()).toHaveCSS("width", "264px");
});

test("18K at 16:9 keeps cards outside the lanes and shows replies in the footer", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto("/?mode=editor-comments&styled=1&keys=18");
  const gutterCard = page.locator('[data-editor-comment="comment-2"]');
  await expect(gutterCard.getByText("3 replies", { exact: true })).toBeVisible();
  const marker = page.locator("[data-editor-comment-marker]:visible").first();
  const playfield = (await marker.boundingBox())!;
  expect(playfield.width).toBe(18 * 64);
  for (const card of await cards(page).all()) {
    const box = (await card.boundingBox())!;
    expect(box.x + box.width <= playfield.x || box.x >= playfield.x + playfield.width).toBe(true);
  }
  await expectPacked(page);
  if (process.env.SCREENSHOTS) await page.screenshot({ path: `${process.env.SCREENSHOTS}/editor-comments-18k.png` });

  await page.setViewportSize({ width: 1280, height: 720 });
  await expect(cards(page)).toHaveCount(0);
  await expect(marker).toBeVisible();
  await expect(page.getByRole("button", { name: "View comments for this difficulty" })).toBeVisible();
});
