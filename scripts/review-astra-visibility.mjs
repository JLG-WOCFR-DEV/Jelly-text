// Remove Playwright's focus emulation, then observe native tab visibility.
import { createRequire } from "node:module";
import { writeFile, mkdtemp, readFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import os from "node:os";
import path from "node:path";
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_CORE_PATH || "playwright-core");
const out = path.resolve("artifacts/astra-personnage-2026-09-26");
const profile = await mkdtemp(path.join(os.tmpdir(), "astra-visibility-"));
const child = spawn(
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  [
    "--remote-debugging-port=0",
    `--user-data-dir=${profile}`,
    "--no-first-run",
    "--no-default-browser-check",
    "--window-size=1280,800",
    "about:blank",
  ],
  { stdio: "ignore" },
);
let port;
for (let i = 0; i < 100 && !port; i++) {
  try {
    port = (await readFile(path.join(profile, "DevToolsActivePort"), "utf8")).split("\n")[0];
  } catch {
    await new Promise((r) => setTimeout(r, 100));
  }
}
if (!port) {
  child.kill();
  throw Error("Chrome debugging endpoint absent");
}
// noDefaults prevents Playwright from enabling its own focus emulation session.
const browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`, { noDefaults: true });
const context = browser.contexts()[0];
const page = await context.newPage();
const result = { startedAt: new Date().toISOString(), errors: [], focusEmulationDisabled: true };
page.on("pageerror", (e) => result.errors.push(String(e)));
const state = () =>
  page.evaluate(() => ({
    hidden: document.hidden,
    visibility: document.visibilityState,
    canvas: { ...document.querySelector("canvas").dataset },
    message: document.querySelector("#chrome-message")?.textContent ?? "",
  }));
try {
  await page.addInitScript(() => localStorage.setItem("jelly-text-help-dismissed", "1"));
  await page.goto("http://127.0.0.1:5273/");
  await page.waitForSelector("canvas");
  await page.waitForTimeout(1500);
  await page.evaluate(() => document.querySelector("[data-testid=scene-mascot]").click());
  await page.waitForFunction(
    () =>
      document.querySelector("canvas").dataset.engine === "hybrid" &&
      document.querySelector("canvas").dataset.mascot &&
      document.querySelector("canvas").dataset.simulationTime !== undefined,
    null,
    { timeout: 45000 },
  );
  await page.waitForTimeout(500);
  await page.evaluate(() => {
    if (document.querySelector("[data-testid=pause]").getAttribute("aria-pressed") === "true")
      document.querySelector("[data-testid=pause]").click();
    window.__events = [];
    document.addEventListener("visibilitychange", () =>
      window.__events.push({
        hidden: document.hidden,
        visibility: document.visibilityState,
        at: performance.now(),
        time: document.querySelector("canvas").dataset.simulationTime,
      }),
    );
  });
  const cdp = await context.newCDPSession(page);
  await cdp.send("Emulation.setFocusEmulationEnabled", { enabled: false });
  await page.bringToFront();
  await page.waitForTimeout(300);
  result.before = await state();
  const other = await context.newPage();
  await other.goto("about:blank");
  const otherCdp = await context.newCDPSession(other);
  await otherCdp.send("Emulation.setFocusEmulationEnabled", { enabled: false });
  await other.bringToFront();
  await page.waitForTimeout(400);
  result.hidden = await state();
  await page.waitForTimeout(1500);
  result.hiddenLater = await state();
  await page.bringToFront();
  await page.waitForTimeout(500);
  result.after = await state();
  result.events = await page.evaluate(() => window.__events);
  result.realHidden = result.hidden.hidden === true && result.hidden.visibility === "hidden";
  result.hiddenSimulationFrozen =
    typeof result.hidden.canvas.simulationTime === "string" &&
    result.hidden.canvas.simulationTime === result.hiddenLater.canvas.simulationTime;
  await page.screenshot({ path: path.join(out, "visibility-restored.png") });
} catch (e) {
  result.failure = String(e);
  process.exitCode = 1;
} finally {
  result.finishedAt = new Date().toISOString();
  await writeFile(path.join(out, "visibility-native.json"), JSON.stringify(result, null, 2));
  await browser.close();
  child.kill();
  console.log(JSON.stringify(result));
}
