import { expect, test, type Page } from "@playwright/test";
import { seed } from "./support";

async function openThreads(page: Page) {
  const ids = await seed();
  const params = new URLSearchParams({ mode: "editor-comments", styled: "1", project: ids.project, user: ids.owner });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`/?${params}`);
  return page.locator(".comments-sidebar");
}

test("posted comments and replies navigate the real editor; resolve and reopen update both surfaces", async ({ page }) => {
  const sidebar = await openThreads(page);
  const body = "检查 00:06:000 (6000|0,6250|2) 的和弦";
  await sidebar.getByRole("textbox", { name: "New discussion" }).fill(body);
  await sidebar.getByRole("button", { name: "Suggestion", exact: true }).click();
  const thread = sidebar.locator("[data-thread-id]").first();
  await expect(thread).toContainText(body);
  await page.getByRole("button", { name: "Jump far", exact: true }).click();
  await thread.getByRole("button", { name: "00:06:000 (6000|0,6250|2)", exact: true }).click();
  await expect(page.getByTestId("comment-time")).toHaveText("6000");
  await expect(page.getByTestId("comment-selection")).toHaveText("note-0,note-2");

  await thread.getByPlaceholder("Reply…").fill("还有 (6375|3,6125|1)");
  await thread.getByPlaceholder("Reply…").press("Enter");
  await thread.getByRole("button", { name: "(6375|3,6125|1)", exact: true }).click();
  await expect(page.getByTestId("comment-selection")).toHaveText("note-1,note-3");

  const id = await thread.getAttribute("data-thread-id");
  const card = page.locator(`[data-editor-comment="${id}"]`);
  await expect(card.getByTitle("Suggestion", { exact: true })).toHaveCSS("color", "rgb(252, 211, 77)");
  await expect(card.getByText("1 reply", { exact: true })).toBeVisible();
  if (process.env.SCREENSHOTS) await page.screenshot({ path: `${process.env.SCREENSHOTS}/editor-comments-replies.png` });

  // A short comment still has an arrow when its reply can be read beside the chart.
  await thread.getByRole("button", { name: "00:06:000 (6000|0,6250|2)", exact: true }).click();
  await sidebar.getByRole("button", { name: "Close comments", exact: true }).click();
  const inlineReference = card.getByRole("button", { name: "(6375|3,6125|1)", exact: true });
  await expect(inlineReference).toHaveCount(0);
  await card.getByRole("button", { name: "Read full comment", exact: true }).click();
  await expect(card.getByText("Host", { exact: true })).toBeVisible();
  await expect(inlineReference).toBeInViewport();
  if (process.env.SCREENSHOTS) await page.screenshot({ path: `${process.env.SCREENSHOTS}/editor-comments-inline-replies.png` });
  await inlineReference.click();
  await expect(page.getByTestId("comment-time")).toHaveText("6125");
  await expect(page.getByTestId("comment-selection")).toHaveText("note-1,note-3");
  await expect(sidebar).toHaveCount(0);
  await card.getByRole("button", { name: "Collapse", exact: true }).click();
  await expect(inlineReference).toHaveCount(0);
  await card.getByRole("button", { name: /^Open .* comment at/ }).click();

  const visibility = sidebar.getByRole("switch", { name: "Show comments on the playfield" });
  await expect(visibility).toBeChecked();
  await visibility.click();
  await expect(visibility).not.toBeChecked();
  await expect(card).toHaveCount(0);
  await expect(thread).toBeVisible();
  await visibility.click();
  await expect(card).toBeVisible();

  await thread.getByRole("button", { name: "Resolve", exact: true }).click();
  await expect(thread).toHaveAttribute("data-resolved", "true");
  await expect(thread.getByRole("img", { name: "Resolved", exact: true })).toBeVisible();
  await expect(card.getByTitle("Resolved", { exact: true })).toHaveCSS("color", "rgb(52, 211, 153)");
  await expect(thread).toHaveClass(/ring-emerald-400/);
  await thread.getByRole("button", { name: "Suggestion", exact: true }).click();
  await thread.getByRole("button", { name: "Reopen", exact: true }).click();
  await expect(thread).toHaveAttribute("data-resolved", "false");
  await expect(card.getByTitle("Suggestion", { exact: true })).toHaveCSS("color", "rgb(252, 211, 77)");
});

test("opening another difficulty's thread lets its timestamp select that difficulty's notes once", async ({ page }) => {
  const sidebar = await openThreads(page);
  await page.getByRole("button", { name: "Switch difficulty", exact: true }).click();
  await sidebar.getByRole("textbox", { name: "New discussion" }).fill("00:06:125 (6125|1,6375|3)");
  await sidebar.getByRole("button", { name: "Problem", exact: true }).click();
  await expect(sidebar.locator("[data-thread-id]")).toHaveCount(1);
  await page.getByRole("button", { name: "Switch difficulty", exact: true }).click();
  await expect(page.getByTestId("comment-difficulty")).toHaveText("d1");
  await expect(sidebar.locator("[data-thread-id]")).toHaveCount(0);
  await page.getByRole("button", { name: "Open Hard thread", exact: true }).click();
  await sidebar.getByRole("button", { name: "00:06:125 (6125|1,6375|3)", exact: true }).click();
  await expect(page.getByTestId("comment-difficulty")).toHaveText("d2");
  await expect(page.getByTestId("comment-time")).toHaveText("6125");
  await expect(page.getByTestId("comment-selection")).toHaveText("other-note-1,other-note-3");
  await page.getByRole("button", { name: "Jump far", exact: true }).click();
  await page.getByRole("button", { name: "Switch difficulty", exact: true }).click();
  await page.getByRole("button", { name: "Switch difficulty", exact: true }).click();
  await expect(page.getByTestId("comment-time")).toHaveText("30000");
});

test("read full comment stays beside the chart and a sidebar reveal scrolls only the list", async ({ page }) => {
  const sidebar = await openThreads(page);
  const reference = "00:06:000 (6000|0,6250|2)";
  const ending = "Keep this last line visible when the discussion is expanded.";
  await sidebar.getByRole("textbox", { name: "New discussion" }).fill(`Check the chord.\n${reference}\n${"Review the next note as well.\n".repeat(5)}${ending}`);
  await sidebar.getByRole("button", { name: "Suggestion", exact: true }).click();
  const thread = sidebar.locator("[data-thread-id]").first();
  await expect(thread).toContainText(ending);
  const id = await thread.getAttribute("data-thread-id");
  await thread.getByRole("button", { name: "Resolve", exact: true }).click();
  await expect(thread).not.toContainText(ending);
  await sidebar.getByRole("button", { name: "Close comments", exact: true }).click();
  await page.getByRole("spinbutton", { name: "Preview time" }).fill("6250");

  // Model the desktop dock inside a document with room to scroll.
  await page.evaluate(() => {
    document.documentElement.style.overflowY = "auto";
    document.body.style.overflowY = "visible";
    document.body.style.height = "150vh";
  });
  const card = page.locator(`[data-editor-comment="${id}"]`);
  const read = card.getByRole("button", { name: "Read full comment", exact: true });
  await read.click();
  await expect(sidebar).toHaveCount(0);
  await expect(card).toContainText(ending);
  await expect(page.getByTestId("comment-time")).toHaveText("6250");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);

  // Opening the discussion through the card header remains available.
  const open = card.getByRole("button", { name: /^Open .* comment at/ });
  await open.click();
  await expect(sidebar).toBeVisible();
  const toggle = thread.getByRole("button", { name: "Suggestion", exact: true });
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(thread).toContainText(ending);
  await expect(page.getByTestId("comment-time")).toHaveText("6000");
  // A second request can unfold the same thread while its highlight is active.
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await open.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await page.waitForTimeout(350);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  await thread.getByRole("button", { name: reference, exact: true }).click();
  await expect(page.getByTestId("comment-time")).toHaveText("6000");
  await expect(page.getByTestId("comment-selection")).toHaveText("note-0,note-2");
});
