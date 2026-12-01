import { recipeOutput } from "./recipe-output.mjs";
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
const require = createRequire(import.meta.url),
  { chromium } = require("playwright-core");
const base = process.argv[2] ?? "http://127.0.0.1:5273/",
  _phase = process.argv[3] ?? "local",
  out = process.argv[4] ?? recipeOutput("default-ghost");
await mkdir(out, { recursive: true });
const report = { base, errors: [] },
  browser = await chromium.launch({ channel: "chrome", headless: false });
const assert = (ok, message) => {
  if (!ok) throw new Error(message);
};
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  page.on("pageerror", (error) => report.errors.push(String(error)));
  await page.goto(new URL("?decor=salon", base).href);
  await page.waitForSelector("#status[hidden]", { state: "attached", timeout: 90000 });
  const help = page.getByTestId("help-dismiss");
  if (await help.isVisible()) await help.click();
  await page.waitForTimeout(1500);
  const data = () => page.locator("canvas[data-engine]").evaluate((c) => ({ ...c.dataset }));
  report.welcome = await data();
  assert(report.welcome.mascot, "fresh welcome has a controllable character");
  await page.screenshot({ path: `${out}/accueil.jpg`, type: "jpeg", quality: 85 });
  await page.getByRole("button", { name: "Ajouter", exact: true }).click();
  assert((await page.getByTestId("add-mascot-shape").inputValue()) === "ghost", "Add defaults to ghost");
  assert(
    (await page.getByTestId("add-mascot").locator("svg").getAttribute("data-shape")) === "ghost",
    "default icon is a ghost",
  );
  await page.screenshot({ path: `${out}/ajouter.jpg`, type: "jpeg", quality: 85 });
  await page.getByTestId("add-mascot").click();
  await page.getByTestId("mascot-shape").waitFor({ state: "visible" });
  assert((await page.getByTestId("mascot-shape").inputValue()) === "ghost", "actual inserted character is a ghost");
  assert(
    (await page.locator(".mascot-reaction svg").getAttribute("data-shape")) === "ghost",
    "selected portrait matches",
  );
  await page.getByTestId("mascot-shape").selectOption("drop");
  await page.waitForFunction(() => document.querySelector(".mascot-reaction svg")?.dataset.shape === "drop");
  await page.getByTestId("undo").click();
  await page.waitForFunction(() => document.querySelector(".mascot-reaction svg")?.dataset.shape === "ghost");
  await page.getByRole("button", { name: "Scènes", exact: true }).click();
  await page.locator("button.scene-card", { hasText: "Un visage à déplacer" }).click();
  await page.getByRole("button", { name: "Mascotte", exact: true }).click();
  assert((await page.getByTestId("mascot-shape").inputValue()) === "ghost", "main mascot presentation is a ghost");
  await page.screenshot({ path: `${out}/personnage.jpg`, type: "jpeg", quality: 85 });
  report.asset = await page.locator('script[type="module"]').last().getAttribute("src");
  assert(!report.errors.length, "no browser error");
} catch (e) {
  report.failure = String(e);
  throw e;
} finally {
  await writeFile(`${out}/review.json`, JSON.stringify(report, null, 2));
  await browser.close();
}
