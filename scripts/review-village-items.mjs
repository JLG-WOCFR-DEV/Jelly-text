import { review, assert, ready, state } from "./review-012-helpers.mjs";
import { createVillageDocument } from "../src/app/scene.ts";
import { dailyPickups } from "#sim/items.ts";
import { groundFinds } from "./village-review-kit.mjs";
await review("village-items", async ({ browser, base, report, shot }) => {
  const doc = createVillageDocument(),
    items = dailyPickups("2026-10-22", doc),
    finds = groundFinds(doc, "2026-10-22");
  doc.objects[0].position = [items[0].x, 0.165, items[0].z];
  const page = await browser.newPage({ viewport: { width: 1280, height: 860 } });
  page.setDefaultTimeout(120000);
  page.on("pageerror", (e) => report.errors.push(String(e)));
  await page.clock.setFixedTime(new Date("2026-10-22T10:00:00+02:00"));
  await page.addInitScript((doc) => {
    localStorage.clear();
    localStorage.setItem("jelly-text-draft-v1", JSON.stringify(doc));
  }, doc);
  await page.goto(base);
  await ready(page);
  for (let i = 0; i < 5; i++) {
    if (i) {
      await page.keyboard.press("Escape");
      await page.waitForFunction(() => !document.querySelector("canvas[data-engine]").dataset.transaction);
      await page.getByTestId("open-studio").click();
      await page
        .getByTestId("object-list")
        .getByRole("button", { name: /^Petit fantôme/ })
        .first()
        .click();
      await page.getByTestId("position-x").fill((items[i].x * 100).toFixed(1));
      await page.getByTestId("position-z").fill((items[i].z * 100).toFixed(1));
      const y = page.getByTestId("position-y");
      await y.fill(Number(await y.inputValue()).toFixed(1));
      await page.getByTestId("apply-position").click();
      await page.waitForFunction((p) => {
        const [x, , z] = document.querySelector("canvas[data-engine]").dataset.mascot.split(",").map(Number);
        return Math.hypot(x - p.x, z - p.z) < 0.01;
      }, items[i]);
      await page.keyboard.press("Escape");
    }
    await page.getByTestId("tool-explore").click();
    await page.waitForTimeout(800);
    await shot(page, `pose-${i}`, { state: await state(page), expected: items[i] });
    await page.getByTestId("village-target").filter({ hasText: "Ramasser" }).waitFor();
    await page.keyboard.press("e");
    await page.waitForFunction(
      (n) => Number(document.querySelector("canvas[data-engine]").dataset.villagePickups) === n,
      finds - 1 - i,
    );
  }
  await page.keyboard.press("i");
  await page.getByTestId("village-panel").waitFor();
  await shot(page, "01-cinq-trouvailles", { state: await state(page) });
  await page.getByTestId("village-drop-0").click();
  await page.waitForTimeout(400);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(400);
  await shot(page, "apres-jet", {
    state: await state(page),
    prompt: await page.getByTestId("village-target").textContent(),
    announcement: await page.getByTestId("announcer").textContent(),
  });
  await page.getByTestId("village-target").filter({ hasText: "Ramasser" }).waitFor();
  await page.keyboard.press("Enter");
  await page.waitForFunction(
    (n) => Number(document.querySelector("canvas[data-engine]").dataset.villagePickups) === n,
    finds - 5,
  );
  await shot(page, "02-repris-au-sol", { state: await state(page) });
  await page.getByTestId("village-collection").click();
  assert(
    (await page.getByTestId("village-panel").textContent()).includes("Trouvé le 2026-10-22"),
    "first discovery dates visible",
  );
  await shot(page, "03-bonbontheque");
  await page.keyboard.press("Escape");
  await page.clock.setFixedTime(new Date("2026-10-23T10:00:00+02:00"));
  await page.waitForFunction(
    (n) => Number(document.querySelector("canvas[data-engine]").dataset.villagePickups) === n,
    groundFinds(doc, "2026-10-23"),
  );
  await shot(page, "04-nouveau-jour", { state: await state(page) });
});
