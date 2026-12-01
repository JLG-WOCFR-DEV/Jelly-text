// Plan 019, phase 2, lot 6: four seasons painted on the island's meadows and the town's canopies.
import { review, assert, state, ready } from "./review-012-helpers.mjs";
import { installVillageDate } from "./village-date-clock.mjs";
import { createVillageDocument } from "../src/app/scene.ts";
import { NavGrid } from "#world/navgrid.ts";

await review("seasons", async ({ browser, base, report, shot }) => {
  const doc = createVillageDocument(),
    start = new NavGrid(doc).nearest({ x: -1.35, z: -0.35 });
  doc.objects[0].position = [start.x, 0.22, start.z];
  doc.quality = "balanced";
  report.seasons = [];
  for (const [season, date] of [
    ["strawberry", "2026-04-15T10:00:00+02:00"],
    ["lemon", "2026-07-15T10:00:00+02:00"],
    ["praline", "2026-10-15T10:00:00+02:00"],
    ["frost", "2027-01-15T10:00:00+01:00"],
  ]) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 860 } });
    page.setDefaultTimeout(90000);
    page.on("pageerror", (e) => report.errors.push(String(e)));
    await installVillageDate(page, new Date(date));
    await page.addInitScript((doc) => {
      if (!sessionStorage.getItem("season-seeded")) {
        localStorage.clear();
        localStorage.setItem("jelly-text-draft-v1", JSON.stringify(doc));
        indexedDB.deleteDatabase("jelly-save");
        sessionStorage.setItem("season-seeded", "1");
      }
    }, doc);
    await page.goto(new URL("apps/game/", base).href);
    await ready(page);
    await page.waitForFunction(() => document.querySelector("canvas[data-engine]")?.dataset.tool === "explore");
    await page.waitForTimeout(2500);
    const s = await state(page);
    report.seasons.push({ season, shown: s.season });
    assert(s.season === season, `${date.slice(0, 10)} is ${season} (shown ${s.season})`);
    await shot(page, `${report.seasons.length}-${season}`);
    await page.close();
  }
});
