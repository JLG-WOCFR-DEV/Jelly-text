import { recipeOutput } from "./recipe-output.mjs";
// Real Chrome check of plan 010: phone toolbar, right-click colours, player settings, hints and living-room goals.
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
const require = createRequire(import.meta.url),
  { chromium } = require("playwright-core");
const base = process.argv[2] ?? "http://127.0.0.1:5273/",
  out = process.argv[3] ?? recipeOutput("ergonomie");
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: false });
const report = { base, errors: [], steps: [] };
const assert = (ok, message) => {
  if (!ok) throw new Error(message);
};
const FORBIDDEN = /GPU|[Hh]ybride|[Ll]aboratoire|Profil du|Debug|Mesures/;
async function open(options, query = "?decor=salon", { keepHelp = false } = {}) {
  const page = await browser.newPage(options);
  page.on("pageerror", (e) => report.errors.push(String(e)));
  await page.goto(base + query);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForSelector("#status[hidden]", { state: "attached", timeout: 90000 });
  await page.waitForTimeout(1200);
  const resume = page.getByRole("button", { name: "Reprendre", exact: true });
  if (await resume.isVisible()) await resume.click();
  if (!keepHelp) {
    const help = page.getByTestId("help-dismiss");
    if (await help.isVisible()) await help.click();
  }
  return page;
}
const canvas = (page) => page.locator("canvas[data-engine]").evaluate((c) => ({ ...c.dataset }));
const shot = async (page, name, extra = {}) => {
  await page.screenshot({ path: join(out, name + ".jpg"), type: "jpeg", quality: 82 });
  report.steps.push({ name, ...extra });
  console.log(name, JSON.stringify(extra));
};
async function findShape(page) {
  for (const y of [560, 600, 640, 520])
    for (let x = 420; x <= 900; x += 30) {
      await page.mouse.move(x, y);
      await page.mouse.down();
      const hit = (await canvas(page)).hit;
      await page.mouse.up();
      if (hit && /^\d+$/.test(hit)) return { x, y };
    }
  throw new Error("no shape under the probe grid");
}
/** Visible text plus accessible names of every visible element. */
const spoken = (page) =>
  page.evaluate(() => {
    const parts = [document.body.innerText];
    for (const node of document.querySelectorAll("[aria-label],[title]")) {
      if (node.closest("[hidden]") || !node.getClientRects().length) continue;
      parts.push(node.getAttribute("aria-label") ?? "", node.getAttribute("title") ?? "");
    }
    return parts.join("\n");
  });
try {
  // 1. Phone toolbar: never scrolls, every action within two gestures.
  for (const [width, height] of [
    [320, 640],
    [320, 844],
    [360, 844],
    [390, 844],
    [414, 844],
    [600, 844],
    [1280, 844],
  ]) {
    const page = await open({
      viewport: { width, height },
      hasTouch: width < 800,
      isMobile: width < 800,
      deviceScaleFactor: 2,
    });
    const rail = await page
      .locator(".studio-tool-rail")
      .evaluate((r) => ({ scroll: r.scrollWidth, client: r.clientWidth }));
    const pageScroll = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    const small = await page.locator(".studio-tool-rail button").evaluateAll((nodes) =>
      nodes
        .filter((n) => n.getClientRects().length)
        .map((n) => {
          const b = n.getBoundingClientRect();
          return [n.dataset.testid, Math.round(b.width), Math.round(b.height)];
        })
        .filter(([, w, h]) => w < 44 || h < 44),
    );
    await shot(page, `01-barre-${width}-${height}`, { rail, pageScroll, small });
    assert(rail.scroll <= rail.client + 1 && pageScroll <= 0, `toolbar fits at ${width}px`);
    assert(!small.length, `44 px targets at ${width}px: ${JSON.stringify(small)}`);
    if ((width === 320 && height === 640) || width === 390) {
      await page.getByTestId("tool-more").click();
      await page.getByTestId("tc-menu-item-decor").click();
      const panel = page.getByTestId("decor-panel");
      await page.waitForTimeout(500);
      const layout = await panel.evaluate((n) => {
        const r = n.getBoundingClientRect();
        return {
          left: r.left,
          right: r.right,
          bottom: r.bottom,
          position: getComputedStyle(n).position,
          overflow: document.documentElement.scrollWidth - innerWidth,
        };
      });
      const smallDecor = await panel.locator('button,input[type="range"]').evaluateAll((nodes) =>
        nodes
          .map((n) => {
            const r = n.getBoundingClientRect();
            return [r.width, r.height];
          })
          .filter(([w, h]) => w < 44 || h < 44),
      );
      assert(
        layout.position === "fixed" &&
          layout.left >= 0 &&
          layout.right <= width &&
          layout.bottom <= height &&
          layout.overflow === 0 &&
          !smallDecor.length,
        `bottom decor sheet and 44 px targets at ${width} × ${height}`,
      );
      await shot(page, `decor-${width}-${height}`, layout);
      await page.keyboard.press("Escape");
    }
    if (width === 390) {
      await page.getByTestId("tool-more").click();
      await page.waitForTimeout(200);
      await shot(page, "02-menu-plus-390");
      await page.getByTestId("tc-menu-item-settings").click();
      await page.waitForTimeout(400);
      assert(
        (await page.evaluate(() =>
          document.querySelector('[data-testid="settings"]').getAttribute("aria-expanded"),
        )) === "true",
        "Plus → Réglages opens the settings",
      );
    }
    await page.close();
  }

  // 2. Desktop right click: the shape's colours at the pointer.
  const page = await open({ viewport: { width: 1280, height: 860 } });
  const shape = await findShape(page);
  await page.mouse.click(shape.x, shape.y, { button: "right" });
  await page.waitForTimeout(400);
  const menu = page.getByTestId("color-menu");
  assert(await menu.isVisible(), "right click opens the colour menu");
  await shot(page, "03-clic-droit-couleurs", { title: await menu.locator(".color-menu-title").textContent() });
  await page.getByTestId("color-menu-strawberry").click();
  await page.waitForTimeout(500);
  assert(!(await menu.isVisible()), "choosing a colour closes the menu");
  const undo = await page.getByTestId("undo").getAttribute("title");
  report.colourUndo = undo;
  assert(undo && undo !== "Rien à annuler", "the colour change is undoable");
  await shot(page, "04-couleur-appliquee", { undo });
  await page.mouse.click(shape.x, shape.y, { button: "right" });
  await page.waitForTimeout(300);
  await page.keyboard.press("Escape");
  assert(!(await menu.isVisible()), "Escape closes the colour menu");

  // 3. Player settings: no engine words anywhere.
  await page.getByTestId("settings").click();
  await page.waitForTimeout(300);
  for (const label of ["Décor", "Scènes", "Mascotte"]) {
    await page
      .locator(".panel-nav")
      .getByRole("button", { name: label, exact: true })
      .click()
      .catch(() => {});
    await page.waitForTimeout(250);
  }
  const words = (await spoken(page)).match(FORBIDDEN);
  report.forbidden = words?.[0] ?? null;
  await shot(page, "05-reglages-joueur", { forbidden: report.forbidden });
  assert(!words, `player mode shows no engine word: ${words?.[0]}`);
  await page.close();
  const dev = await open({ viewport: { width: 1280, height: 860 } }, "?decor=salon&dev=1");
  await dev.getByTestId("settings").click();
  await dev.waitForTimeout(300);
  assert(
    await dev.locator(".panel-nav").getByRole("button", { name: "Debug", exact: true }).count(),
    "?dev=1 brings the developer panels back",
  );
  await shot(dev, "06-reglages-dev");
  await dev.close();

  // 4. Hints: idle, then the keyboard hint; a key sends it away.
  const coach = await open({ viewport: { width: 1280, height: 860 } });
  await coach.waitForTimeout(7000);
  const bubble = coach.getByTestId("coach-bubble");
  assert(
    (await bubble.isVisible()) && (await bubble.textContent()).includes("Flèches"),
    "six idle seconds bring the keyboard hint",
  );
  await shot(coach, "07-indice-fleches");

  // 5. Goals: walk onto the sofa, the toast and the card follow.
  await coach.keyboard.down("ArrowUp");
  await coach.waitForTimeout(1700);
  await coach.keyboard.up("ArrowUp");
  await coach.waitForTimeout(500);
  const toast = await bubble.textContent();
  report.toast = toast;
  await shot(coach, "08-defi-canape", { toast });
  assert(toast.includes("Défi réussi") && toast.includes("canapé"), "reaching the seat meets the first goal");
  assert(
    (await coach.evaluate(() => localStorage.getItem("jelly-challenges-v1")))?.includes("seat"),
    "the goal is remembered",
  );
  await coach.keyboard.press("Escape");
  await coach.waitForTimeout(300);
  await coach.getByTestId("settings").click();
  await coach.locator(".panel-nav").getByRole("button", { name: "Mascotte", exact: true }).click();
  await coach.waitForTimeout(300);
  await coach.getByTestId("challenges").scrollIntoViewIfNeeded();
  const count = await coach.getByTestId("challenges-count").textContent();
  await shot(coach, "09-carte-defis", { count });
  assert(count === "1 / 10", "the card counts the goal");
  await coach.reload();
  await coach.waitForSelector("#status[hidden]", { state: "attached", timeout: 90000 });
  await coach.waitForTimeout(800);
  assert(
    (await coach.evaluate(() => localStorage.getItem("jelly-coach-v1")))?.includes("play-keys"),
    "a shown hint is not shown again",
  );
  await coach.close();
  await (await import("./village-ergonomie.mjs")).reviewVillageErgonomie({ browser, base, report, shot });
  assert(!report.errors.length, "no browser error");
} catch (e) {
  report.failure = String(e);
  throw e;
} finally {
  await writeFile(join(out, "review.json"), JSON.stringify(report, null, 2));
  await browser.close();
}
