// Minimal regression: a second live village must finish loading while the first remains open.
import { review, ready, assert, state } from "./review-012-helpers.mjs";
import { freshVillage } from "./village-review-kit.mjs";
import { checkGpu } from "./review-gpu.mjs";
import { installVillageDate } from "./village-date-clock.mjs";
await review("village-loading", async ({ browser, base, report, shot }) => {
  const date = new Date("2026-10-22T10:00:00+02:00");
  const context = await browser.newContext({ viewport: { width: 1280, height: 860 } });
  const first = await freshVillage({ newPage: () => context.newPage() }, base, report, { date });
  report.secondGpu = checkGpu();
  const second = await context.newPage();
  second.setDefaultTimeout(90000);
  second.on("pageerror", (e) => report.errors.push(String(e)));
  await installVillageDate(second, date);
  await second.goto(base, { waitUntil: "commit" });
  if (process.argv.includes("--background")) await first.bringToFront();
  report.visibilityBeforeReady = await second.evaluate(() => document.visibilityState);
  await ready(second);
  report.visibilityAfterReady = await second.evaluate(() => document.visibilityState);
  assert(report.visibilityAfterReady === "visible", "ready activates the village page before interaction");
  assert((await state(second)).floor === "town", "second village is live");
  await shot(second, "02-second-village");
  await context.close();
});
