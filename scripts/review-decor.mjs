import { review, assert, state } from "./review-012-helpers.mjs";
import { townDocument, loadTownFixture } from "./town-review-kit.mjs";

await review("decor", async ({ browser, base, report, shot }) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 860 } });
  page.on("pageerror", (e) => report.errors.push(String(e)));
  await page.goto(base);
  await page.evaluate(() => localStorage.clear());
  await loadTownFixture(page, townDocument());
  const help = page.getByTestId("help-dismiss");
  if (await help.isVisible()) await help.click();
  const trigger = page.getByTestId("tool-decor");
  await trigger.focus();
  await page.keyboard.press("Enter");
  assert(
    await page.getByTestId("decor-town").evaluate((n) => n === document.activeElement),
    "checked place receives focus",
  );
  await page.keyboard.press("ArrowDown");
  await page.waitForFunction(() => document.querySelector("canvas[data-engine]")?.dataset.floor === "candy");
  assert((await page.getByTestId("decor-candy").getAttribute("aria-checked")) === "true", "arrow chooses the river");
  await shot(page, "01-riviere-au-clavier", { state: await state(page) });
  await page.keyboard.press("Tab"); // the moment group
  assert(
    await page.getByTestId("decor-hour-morning").evaluate((n) => n === document.activeElement),
    "Tab skips the other places",
  );
  await page.keyboard.press("Tab");
  const slider = page.getByTestId("slider-hour");
  assert(await slider.evaluate((n) => n === document.activeElement), "Tab enters the fine adjustment");
  await page.keyboard.press("End");
  await page.waitForTimeout(100);
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press("ArrowLeft");
    await page.waitForTimeout(100);
  }
  await page.keyboard.press("Tab"); // commit keyboard gesture
  await page.waitForFunction(() => document.querySelector('[data-testid="slider-hour"]')?.value === "21");
  await page
    .getByTestId("announcer")
    .filter({ hasText: /^21 h,/ })
    .waitFor({ state: "attached", timeout: 45000 });
  await shot(page, "02-21-heures", { announcement: await page.getByTestId("announcer").textContent() });
  await page.keyboard.press("Escape");
  assert(await trigger.evaluate((n) => n === document.activeElement), "Escape returns focus to Décor");
  await trigger.click();
  await page.getByTestId("decor-salon").click();
  // The accepted command can load the living room for the first time. Focus is
  // promised when the popover closes, after that command has completed.
  await page.getByTestId("decor-panel").waitFor({ state: "hidden" });
  assert(await trigger.evaluate((n) => n === document.activeElement), "a choice returns focus");
  await trigger.click();
  await page.mouse.click(1000, 700);
  assert(await trigger.evaluate((n) => n === document.activeElement), "an outside click returns focus");
  await shot(page, "03-focus-restitue", { state: await state(page) });
});
