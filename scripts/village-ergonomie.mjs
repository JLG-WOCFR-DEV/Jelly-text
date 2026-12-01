import { assert, state } from "./review-012-helpers.mjs";
import { freshVillage } from "./village-review-kit.mjs";
import { createVillageDocument } from "../src/app/scene.ts";
import { initialVillage } from "#sim/store.ts";
import { dailyPickups } from "#sim/items.ts";
import { TOWN, TOWN_SCALE as K } from "../src/physics/town-layout.ts";
export async function reviewVillageErgonomie({ browser, base, report, shot }) {
  for (const [width, height] of [
    [390, 844],
    [320, 640],
  ]) {
    const doc = createVillageDocument(),
      date = new Date("2026-10-03T10:00:00+02:00"),
      save = initialVillage(date),
      g = doc.objects.find((o) => o.villager === "guimauve");
    save.pockets = [
      { item: "bench", quantity: 1 },
      { item: "sugar", quantity: 3 },
      { item: "dragee", quantity: 1 },
    ];
    save.collected = dailyPickups(save.day, doc).map((p) => p.id);
    doc.objects[0].position = [g.position[0], 0.22, g.position[2] + 0.075];
    const page = await freshVillage(browser, base, report, {
      doc,
      date,
      save,
      viewport: { width, height },
      touch: true,
    });
    await shot(page, `village-accueil-${width}`, { state: await state(page) });
    const check = async (name) => {
      const metrics = await page.getByTestId("village-panel").evaluate((p) => {
        const r = p.getBoundingClientRect();
        return {
          left: r.left,
          right: r.right,
          bottom: r.bottom,
          position: getComputedStyle(p).position,
          overflow: document.documentElement.scrollWidth - innerWidth,
          small: [...p.querySelectorAll("button")]
            .filter((b) => b.getClientRects().length)
            .map((b) => ({
              label: b.textContent,
              w: b.getBoundingClientRect().width,
              h: b.getBoundingClientRect().height,
            }))
            .filter((b) => b.w < 44 || b.h < 44),
        };
      });
      assert(
        metrics.position === "fixed" &&
          metrics.left >= 0 &&
          metrics.right <= width &&
          metrics.bottom <= height &&
          metrics.overflow === 0 &&
          !metrics.small.length,
        `${name} bottom sheet and 44px targets ${width}`,
      );
      await shot(page, `village-${name}-${width}`, metrics);
    };
    await page.getByTestId("tool-explore").tap();
    const action = await page.getByTestId("village-action").boundingBox();
    assert(action?.width >= 44 && action?.height >= 44, "large touch Action");
    await page.getByTestId("village-pockets").tap();
    await check("poches");
    await page.keyboard.press("Tab");
    assert(
      await page.getByTestId("village-panel").evaluate((p) => p.contains(document.activeElement)),
      "focus trapped in pockets",
    );
    await page.getByTestId("village-close").tap();
    await page.getByTestId("village-target").filter({ hasText: "Parler" }).waitFor();
    await page.getByTestId("village-action").tap();
    await check("dialogue");
    await page.getByTestId("village-close").tap();
    await page.getByTestId("village-pockets").tap();
    await page.getByTestId("village-install-bench").tap();
    await page.getByRole("dialog", { name: "Aménager", exact: true }).waitFor();
    await check("amenager");
    await page.getByRole("button", { name: "Tourner", exact: true }).tap();
    await page.getByRole("button", { name: "Annuler la pose", exact: true }).tap();
    await page.close();
    const workshopDoc = createVillageDocument(),
      hall = TOWN.buildings.find((b) => b.id === "hall");
    workshopDoc.objects[0].position = [(hall.x + hall.w * 0.3) * K, 0.22, (hall.z + hall.d / 2 + 0.04) * K];
    const workshop = await freshVillage(browser, base, report, {
      doc: workshopDoc,
      date,
      save,
      viewport: { width, height },
      touch: true,
    });
    await workshop.getByTestId("tool-explore").tap();
    await workshop.getByTestId("village-target").filter({ hasText: "Fabriquer" }).waitFor();
    await workshop.getByTestId("village-action").tap();
    const overflow = await workshop.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    assert(overflow === 0, "workshop does not overflow");
    await shot(workshop, `village-atelier-${width}`, { state: await state(workshop) });
    await workshop.close();
  }
}
