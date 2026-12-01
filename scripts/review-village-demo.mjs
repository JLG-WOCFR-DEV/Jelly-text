import { join } from "node:path";
import { stat } from "node:fs/promises";
import { review, assert, state, hold } from "./review-012-helpers.mjs";
import { freshVillage } from "./village-review-kit.mjs";
import { createVillageDocument } from "../src/app/scene.ts";
import { residentBudget } from "#sim/schedule.ts";
await review("village-demo", async ({ browser, base, out, report, shot }) => {
  const doc = createVillageDocument();
  doc.light.hour = 13;
  const page = await freshVillage(browser, base, report, { doc });
  await page.waitForTimeout(6000);
  await shot(page, "01-visite-avant-video", { state: await state(page) });
  await page.getByTestId("settings").click();
  await page.locator(".panel-nav").getByRole("button", { name: "Export", exact: true }).click();
  await page.getByTestId("video-record").click();
  await page.getByTestId("video-pill").waitFor();
  await page.waitForTimeout(800);
  assert(!(await page.getByTestId("village-banner").isVisible()), "gameplay banner hidden while filming");
  assert((await state(page)).villagePickups === "0", "daily pickups excluded from recording");
  assert((await state(page)).villageHour === "13", "video uses the document hour");
  const before = JSON.parse((await state(page)).villagers);
  await hold(page, "ArrowRight", 1800);
  await page.keyboard.press("Space");
  await hold(page, "ArrowUp", 1800);
  await page.waitForTimeout(1200);
  const after = JSON.parse((await state(page)).villagers);
  const drift = Math.max(
    0,
    ...before.map((a) => {
      const b = after.find((b) => b.id === a.id);
      return b ? Math.hypot(a.x - b.x, a.z - b.z) : Infinity;
    }),
  );
  report.filming = { residents: before.length, drift };
  assert(
    before.length === residentBudget() && after.length === before.length && drift < 0.02,
    "the whole village remains at rest while filming",
  );
  await shot(page, "02-visite-filmee", { drift, state: await state(page) });
  const downloading = page.waitForEvent("download");
  await page.getByTestId("video-stop").click();
  await page.getByTestId("share-sheet").waitFor();
  await page.waitForFunction(() => {
    const v = document.querySelector(".share-preview video");
    return v?.videoWidth > 0 && v.readyState >= 2;
  });
  await page.locator(".share-preview video").evaluate((v) => v.play());
  await page.waitForFunction(() => document.querySelector(".share-preview video").currentTime > 0.1);
  report.decoded = await page
    .locator(".share-preview video")
    .evaluate((v) => ({ width: v.videoWidth, height: v.videoHeight, time: v.currentTime }));
  await page.getByTestId("share-download").click();
  const download = await downloading,
    path = join(out, "visite-village.webm");
  await download.saveAs(path);
  const bytes = (await stat(path)).size;
  assert(bytes > 20000, "real WebM download");
  report.video = { file: "visite-village.webm", bytes, drift };
  await shot(page, "03-video-prete");
});
