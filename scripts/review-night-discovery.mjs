import { review, assert, state } from "./review-012-helpers.mjs";
import { townDocument, loadTownFixture } from "./town-review-kit.mjs";

await review("night-discovery", async ({ browser, base, report, shot }) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 860 } });
  page.on("pageerror", (e) => report.errors.push(String(e)));
  await page.goto(base);
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem("jelly-coach-v1", JSON.stringify(["play-keys", "town-roof", "space-bounce"]));
  });
  const doc = townDocument();
  doc.objects = [doc.objects[0]];
  doc.objects[0].position = [-0.33, 0.115, -0.16];
  doc.light.hour = 13;
  await loadTownFixture(page, doc);
  const dismiss = page.getByTestId("help-dismiss");
  if (await dismiss.isVisible()) await dismiss.click();
  await page.getByTestId("open-help").click();
  await page.getByTestId("help-full").getByText("Décor et heure", { exact: true }).waitFor();
  await shot(page, "01-aide-decor");
  await dismiss.click();
  const start = Date.now();
  await page
    .locator('[data-testid="coach-bubble"][data-cue="town-night"]')
    .waitFor({ state: "visible", timeout: 60000 });
  report.waitForHintSeconds = (Date.now() - start) / 1000;
  await shot(page, "02-indice-nuit");
  await page.getByTestId("coach-action").click();
  await page.getByTestId("decor-hour-night").click();
  const resume = page.getByRole("button", { name: "Reprendre", exact: true });
  if (await resume.isVisible()) await resume.click();
  await page.getByTestId("tool-explore").click();
  await page
    .locator('[data-testid="coach-bubble"][data-cue="challenge-town-night"]')
    .waitFor({ state: "visible", timeout: 15000 });
  assert(
    await page.evaluate(() => JSON.parse(localStorage.getItem("jelly-challenges-v1") ?? "[]").includes("town-night")),
    "live contemplation records the challenge",
  );
  await shot(page, "03-defi-statue", { state: await state(page) });
  await page.keyboard.press("Escape");
  await page.getByTestId("settings").click();
  await page.locator(".panel-nav").getByRole("button", { name: "Mascotte", exact: true }).click();
  await page.getByTestId("challenges-town-count").scrollIntoViewIfNeeded();
  assert(
    (await page.getByTestId("challenges-town-count").textContent()) === "1 / 4",
    "the fourth town goal appears in its section",
  );
  await shot(page, "04-carte-defis");
});
