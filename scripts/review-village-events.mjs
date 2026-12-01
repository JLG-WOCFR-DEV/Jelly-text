import { review, assert, state } from "./review-012-helpers.mjs";
import { freshVillage } from "./village-review-kit.mjs";
import { dayEvents } from "#sim/events.ts";
import { setVillageDate } from "./village-date-clock.mjs";
import { residentBudget } from "#sim/schedule.ts";
await review("village-events", async ({ browser, base, report, shot }) => {
  let date = new Date(2026, 9, 22, 10);
  const dates = {};
  for (const kind of ["market", "festival", "rain"]) {
    while (
      !dayEvents(
        `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`,
      )[kind]
    )
      date.setDate(date.getDate() + 1);
    dates[kind] = new Date(date);
    date.setDate(date.getDate() + 1);
  }
  const page = await freshVillage(browser, base, report, { date: dates.market });
  await page.getByTestId("frame-all").click();
  await page.waitForTimeout(1500);
  assert((await state(page)).villageEvent.includes("Marché"), "Sunday market announced");
  await shot(page, "01-marche", { state: await state(page) });
  dates.festival.setHours(23);
  await setVillageDate(page, dates.festival);
  await page.waitForTimeout(8000);
  assert(Number((await state(page)).villageOutside) === residentBudget(), "the whole village at the festival");
  const flies = JSON.parse((await state(page)).villageFireflies);
  assert(flies.length === 90, "ninety visible festival fireflies");
  await shot(page, "02-fete-des-lucioles", { state: await state(page) });
  await setVillageDate(page, dates.rain);
  await page.waitForTimeout(1500);
  assert((await state(page)).villageRain === "true", "sprinkle rain visible");
  await shot(page, "03-pluie-de-vermicelles", { state: await state(page) });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.waitForTimeout(300);
  assert((await state(page)).villageRain === "false", "reduced motion removes rain");
  await shot(page, "04-pluie-desactivee");
  report.dates = Object.fromEntries(Object.entries(dates).map(([k, d]) => [k, d.toISOString()]));
});
