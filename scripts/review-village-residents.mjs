import { review, assert, ready, state } from "./review-012-helpers.mjs";
import { installVillageDate, setVillageDate } from "./village-date-clock.mjs";
import { residentBudget } from "#sim/schedule.ts";
await review("village-residents", async ({ browser, base, report, shot }) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 860 } });
  page.setDefaultTimeout(120000);
  page.on("pageerror", (e) => report.errors.push(String(e)));
  await installVillageDate(page, new Date("2026-10-22T10:00:00+02:00"));
  await page.addInitScript(() => localStorage.clear());
  await page.goto(base);
  await ready(page);
  report.presence = [];
  for (const hour of [10, 23]) {
    await setVillageDate(page, new Date(`2026-10-22T${hour}:00:00+02:00`));
    await page.waitForTimeout(8000);
    const initial = await state(page);
    assert(Number(initial.villageOutside) === (hour === 10 ? residentBudget() : 0), "scheduled presence");
    for (let step = 0; step < 18; step++) {
      await page.waitForTimeout(10000);
      const s = await state(page);
      report.presence.push({
        hour,
        seconds: (step + 1) * 10,
        outside: s.villageOutside,
        villagers: JSON.parse(s.villagers),
        p95: s.p95,
      });
      assert(Number(s.villageOutside) <= residentBudget(), "outside budget");
      if (step === 0 || step === 17) await shot(page, `${hour}h-${step + 1}`, { state: s });
    }
    if (hour === 10) {
      const first = JSON.parse(initial.villagers),
        last = JSON.parse((await state(page)).villagers);
      assert(
        first.some((a) => last.some((b) => b.id === a.id && Math.hypot(a.x - b.x, a.z - b.z) > 0.03)),
        "residents walk in Chrome",
      );
    }
  }
  assert(
    report.presence.filter((p) => p.hour === 10).every((p) => Number(p.outside) === residentBudget()),
    "the full village never falls back to the eco budget",
  );
});
