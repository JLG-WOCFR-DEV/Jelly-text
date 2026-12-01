import { review, assert, ready, state } from "./review-012-helpers.mjs";
import { readVillageSave } from "./village-review-kit.mjs";
await review("village", async ({ browser, base, out, report, shot }) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 860 } });
  page.on("pageerror", (e) => report.errors.push(String(e)));
  await page.clock.install({ time: new Date("2026-10-22T10:00:00+02:00") });
  await page.goto(base);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await ready(page);
  console.log("village-state", JSON.stringify(await state(page)), await page.getByTestId("village-banner").count());
  await page.screenshot({ path: out + "/diagnostic.jpg" });
  await page.getByTestId("village-banner").waitFor();
  assert((await page.getByTestId("village-banner").getAttribute("data-day")) === "2026-10-22", "local day at ten");
  assert(Number((await state(page)).villageHour) === 10, "real-time rendering");
  await shot(page, "01-village-matin", { state: await state(page) });
  await page.getByTestId("tool-decor").click();
  assert(await page.getByTestId("village-real-time").isChecked(), "real-time default");
  assert((await page.getByTestId("slider-hour").inputValue()) === "23", "authored light stays at 23");
  await shot(page, "02-heure-reelle");
  await page.keyboard.press("Escape");
  // Seed before application boot: pagehide legitimately flushes the live owner's state.
  // The seed takes the first format's key and empties the new database: the app migrates it at boot.
  const seeded = { ...(await readVillageSave(page)), nuggets: 123 };
  assert(seeded.day === "2026-10-22", "live save read before seeding");
  await page.addInitScript((save) => {
    if (sessionStorage.getItem("village-currency-seeded")) return;
    localStorage.setItem("jelly-village-v1", JSON.stringify(save));
    indexedDB.deleteDatabase("jelly-save");
    sessionStorage.setItem("village-currency-seeded", "1");
  }, seeded);
  await page.reload();
  await ready(page);
  assert(
    (await page.getByTestId("village-nuggets").textContent()).includes("123"),
    "seeded currency visible before reload",
  );
  await page.reload();
  await ready(page);
  assert((await page.getByTestId("village-nuggets").textContent()).includes("123"), "currency survives reload");
  await page.clock.setSystemTime(new Date("2026-10-23T05:01:00+02:00"));
  await page.waitForFunction(
    () => document.querySelector('[data-testid="village-banner"]')?.dataset.day === "2026-10-23",
  );
  await shot(page, "03-nouveau-jour", { state: await state(page) });
});
