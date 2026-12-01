// Isolated UI qualification; run with a Portly temporary job against the managed server.
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_CORE_PATH || "playwright-core");
const out = path.resolve("artifacts/astra-personnage-2026-09-26");
await mkdir(out, { recursive: true });
const report = { startedAt: new Date().toISOString(), attempts: [], console: [] };
const save = () => writeFile(path.join(out, "interactions.json"), JSON.stringify(report, null, 2));
const browser = await chromium.launch({
  channel: "chrome",
  headless: false,
  ignoreDefaultArgs: ["--disable-backgrounding-occluded-windows"],
  args: ["--enable-unsafe-webgpu", "--enable-features=WebGPU", "--use-angle=metal", "--ignore-gpu-blocklist"],
});
const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
const page = await context.newPage();
page.on("pageerror", (e) => report.console.push({ type: "pageerror", message: String(e) }));
page.on("console", (m) => {
  if (["error", "warning"].includes(m.type())) report.console.push({ type: m.type(), message: m.text() });
});
const click = async (id) => {
  await page.evaluate((id) => {
    const b = document.querySelector(`[data-testid="${id}"]`);
    if (!b || b.disabled) throw Error(`Unavailable ${id}`);
    b.click();
  }, id);
};
const state = () =>
  page.evaluate(() => ({
    canvas: { ...document.querySelector("canvas").dataset },
    hidden: document.hidden,
    visibility: document.visibilityState,
    undo: {
      disabled: document.querySelector("[data-testid=undo]").disabled,
      title: document.querySelector("[data-testid=undo]").title,
    },
    redo: {
      disabled: document.querySelector("[data-testid=redo]").disabled,
      title: document.querySelector("[data-testid=redo]").title,
    },
    message: document.querySelector("#chrome-message")?.textContent ?? "",
  }));
const settle = async () => {
  await page.waitForFunction(() => {
    const d = document.querySelector("canvas")?.dataset;
    return d?.gesture === "rest" && d?.transaction === "";
  });
  await page.waitForTimeout(150);
};
const composition = async () => {
  const pending = page.waitForEvent("download");
  await page.evaluate(() =>
    [...document.querySelectorAll("button")].find((b) => b.textContent === "Exporter la composition").click(),
  );
  const download = await pending;
  const stream = await download.createReadStream();
  const chunks = [];
  for await (const chunk of stream) chunks.push(chunk);
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
};
const resetScene = async () => {
  await click("scene-mascot");
  await page.waitForTimeout(500);
  if ((await state()).canvas.paused !== "1") await click("pause");
  await click("tool-move");
  await page.waitForTimeout(150);
};
try {
  await page.addInitScript(() => localStorage.setItem("jelly-text-help-dismissed", "1"));
  await page.goto("http://127.0.0.1:5273/", { waitUntil: "domcontentloaded" });
  await page.waitForSelector("canvas");
  await page.waitForTimeout(2000);
  await click("panel-tab-scenes");
  await resetScene();
  report.environment = {
    userAgent: await page.evaluate(() => navigator.userAgent),
    viewport: page.viewportSize(),
    initial: await state(),
  };
  await page.screenshot({ path: path.join(out, "initial.png") });
  const box = await page.locator("canvas").boundingBox();
  // The paused witness is reloaded for every gesture; there is no moving target drift.
  const points = [
    [0.5, 0.55],
    [0.5, 0.48],
    [0.48, 0.62],
  ].map(([x, y]) => [box.x + box.width * x, box.y + box.height * y]);
  for (const kind of ["move-release", "cancel-escape"]) {
    for (let index = 1; index <= 25; index++) {
      let accepted = false;
      for (let retry = 0; retry < 3 && !accepted; retry++) {
        await resetScene();
        const beforeDocument = await composition();
        const before = await state();
        const [x, y] = points[retry];
        await page.mouse.move(x, y);
        await page.mouse.down();
        await page.mouse.move(x + 24, y - 14, { steps: 6 });
        try {
          await page.waitForFunction(
            () => {
              const d = document.querySelector("canvas").dataset;
              return d.gesture === "active" && !!d.transaction && d.grabbing === "1";
            },
            null,
            { timeout: 1500 },
          );
        } catch {}
        const held = await state();
        accepted = held.canvas.gesture === "active" && !!held.canvas.transaction && held.canvas.grabbing === "1";
        if (kind === "cancel-escape" || !accepted) await page.keyboard.press("Escape");
        await page.mouse.up();
        await settle();
        const after = await state();
        const afterDocument = await composition();
        const row = { kind, index, retry, point: [x, y], accepted, before, held, after, beforeDocument, afterDocument };
        report.attempts.push(row);
        if (accepted && index === 1) await page.screenshot({ path: path.join(out, `${kind}-after.png`) });
        if (accepted && kind === "move-release" && index === 1) {
          await click("undo");
          await settle();
          const undone = await composition();
          await click("redo");
          await settle();
          const redone = await composition();
          report.undoRedo = {
            before: beforeDocument.objects,
            moved: afterDocument.objects,
            undone: undone.objects,
            redone: redone.objects,
            movedChanged: JSON.stringify(beforeDocument.objects) !== JSON.stringify(afterDocument.objects),
            undoRestored: JSON.stringify(beforeDocument.objects) === JSON.stringify(undone.objects),
            redoRestored: JSON.stringify(afterDocument.objects) === JSON.stringify(redone.objects),
          };
        }
        await save();
        console.log(kind, index, retry, accepted, held.canvas.gesture, held.canvas.transaction);
      }
      if (!accepted) throw Error(`${kind} ${index}: three missed admission attempts`);
    }
  }
  await resetScene();
  await click("pause");
  await page.evaluate(() => {
    window.__astraVisibility = [];
    document.addEventListener("visibilitychange", () =>
      window.__astraVisibility.push({
        hidden: document.hidden,
        state: document.visibilityState,
        at: performance.now(),
        gesture: document.querySelector("canvas").dataset.gesture,
        transaction: document.querySelector("canvas").dataset.transaction,
      }),
    );
  });
  const visible = await state();
  const other = await context.newPage();
  await other.goto("about:blank");
  await other.bringToFront();
  await page.waitForTimeout(1000);
  const hidden = await state();
  await page.waitForTimeout(1200);
  const hiddenLater = await state();
  await page.bringToFront();
  await page.waitForTimeout(750);
  const restored = await state();
  report.visibility = {
    visible,
    hidden,
    hiddenLater,
    restored,
    events: await page.evaluate(() => window.__astraVisibility),
  };
  await other.close();
  report.summary = {
    release: report.attempts.filter((a) => a.accepted && a.kind === "move-release").length,
    cancel: report.attempts.filter((a) => a.accepted && a.kind === "cancel-escape").length,
    cancelRestored: report.attempts
      .filter((a) => a.accepted && a.kind === "cancel-escape")
      .every((a) => JSON.stringify(a.beforeDocument.objects) === JSON.stringify(a.afterDocument.objects)),
    realHidden: hidden.hidden === true && hidden.visibility === "hidden",
  };
} catch (e) {
  report.failure = String(e);
  await page.screenshot({ path: path.join(out, "failure.png") }).catch(() => {});
  process.exitCode = 1;
} finally {
  report.finishedAt = new Date().toISOString();
  await save();
  await browser.close();
  console.log(JSON.stringify({ summary: report.summary, failure: report.failure }));
}
