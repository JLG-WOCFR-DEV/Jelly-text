import { review, assert, state, ready } from "./review-012-helpers.mjs";
import {
  freshVillage,
  moveVillagePlayer,
  readVillageSave,
  waitForVillageSave,
  inHand,
  selectPocketItem,
} from "./village-review-kit.mjs";
import { walkTownTo } from "./town-review-kit.mjs";
import { setVillageDate } from "./village-date-clock.mjs";
import { createVillageDocument } from "../src/app/scene.ts";
import { initialVillage } from "#sim/store.ts";
import { dailyPickups } from "#sim/items.ts";
import { herbariumLeaves, HERBARIUM_TEA } from "#world/herbarium-placement.ts";
import { NavGrid } from "#world/navgrid.ts";
import { TOWN_SCALE as K } from "../src/physics/town-layout.ts";
import { encodeShareLink } from "../src/services/share-link.ts";

const saved = readVillageSave;
const flushed = waitForVillageSave;
async function approach(page, doc, to, report) {
  const [x, , z] = (await state(page)).mascot.split(",").map(Number),
    nav = new NavGrid(doc),
    route = nav.path({ x, z }, to);
  assert(route.length, "real keyboard route exists");
  for (const p of route) {
    const trace = [];
    await walkTownTo(page, [p.x / K, p.z / K], { tolerance: 0.012, maxSteps: 130, hopOverObstacles: true, trace });
    report.walks.push({ to: p, last: trace.at(-1) });
  }
}
await review("village-herbarium", async ({ browser, base, report, shot }) => {
  report.walks = [];
  const doc = createVillageDocument(),
    date = new Date("2026-10-23T10:00:00+02:00"),
    save = initialVillage(date),
    leaves = herbariumLeaves(doc);
  save.collected = dailyPickups(save.day, doc).map((p) => p.id);
  doc.objects[0].position = [leaves[0].x, 0.22, leaves[0].z];
  const page = await freshVillage(browser, base, report, { doc, date, save });
  await page.getByTestId("tool-explore").click();
  await page.getByTestId("village-target").filter({ hasText: "Observer" }).waitFor();
  await shot(page, "01-feuille-dans-la-ville");
  await page.keyboard.press("e");
  assert((await saved(page)).herbarium.observations.river, "observation is durable before the next interaction");
  await page.getByTestId("herbarium-open-notebook").focus();
  await page.keyboard.press("Enter");
  await page.getByTestId("herbarium-progress").filter({ hasText: "1 / 3" }).waitFor();
  await page.keyboard.press("Tab");
  assert(
    await page.getByTestId("village-panel").evaluate((p) => p.contains(document.activeElement)),
    "notebook traps keyboard focus",
  );
  await shot(page, "02-premiere-observation");
  await page.keyboard.press("Escape");
  await flushed(page, (s) => !!s.herbarium.observations.river);
  await page.reload();
  await ready(page);
  await page.getByTestId("village-herbarium").click();
  assert((await page.getByTestId("herbarium-progress").textContent()).includes("1 / 3"), "partial book reloads");
  await page.keyboard.press("Escape");
  await setVillageDate(page, new Date("2026-10-24T10:00:00+02:00"));
  await page
    .getByTestId("village-banner")
    .filter({ has: page.locator("[data-testid=village-nuggets]") })
    .waitFor();
  if ((await state(page)).tool !== "explore") await page.getByTestId("tool-explore").click();
  for (const leaf of leaves.slice(1)) {
    await approach(page, doc, leaf, report);
    for (let n = 0; n < 3 && (await page.getByTestId("village-target").textContent()).includes("Ramasser"); n++)
      await page.keyboard.press("e");
    await page.getByTestId("village-target").filter({ hasText: `Observer` }).waitFor();
    await page.keyboard.press("Enter");
    await page.keyboard.press("Escape");
  }
  await page.getByTestId("village-herbarium").click();
  await page.getByTestId("herbarium-cup").waitFor();
  await shot(page, "03-les-nervures-reunies");
  await page.getByTestId("herbarium-cup").scrollIntoViewIfNeeded();
  await shot(page, "03b-la-tasse-reconstituee");
  await page.keyboard.press("Escape");
  assert(
    await page.getByTestId("village-herbarium").evaluate((b) => b === document.activeElement),
    "closing book restores banner focus without losing E",
  );
  await approach(page, doc, HERBARIUM_TEA, report);
  await page.getByTestId("village-target").filter({ hasText: "goûter" }).waitFor();
  await page.keyboard.press("e");
  await page.getByTestId("herbarium-tea-cocoa").click();
  assert((await saved(page)).herbarium.tea?.flavor === "cocoa", "tea is written without a debounce wait");
  await page.reload();
  await ready(page);
  await moveVillagePlayer(page, HERBARIUM_TEA.x, HERBARIUM_TEA.z);
  await page.keyboard.press("e");
  await page.getByTestId("herbarium-receive-gift").click();
  await shot(page, "04-gouter-et-cadeau");
  await flushed(page, (s) => !!s.herbarium.souvenir);
  await page.keyboard.press("Escape");
  await page.getByTestId("village-pockets").click();
  await selectPocketItem(page, "leafstamp");
  await page.getByTestId("village-install-leafstamp").waitFor();
  const before = await saved(page);
  assert(
    before.pockets.filter((p) => p.item === "leafstamp").reduce((n, p) => n + p.quantity, 0) === 1,
    "one stamp in pockets",
  );
  await page.keyboard.press("Escape");
  await page.keyboard.press("e");
  await page.getByTestId("herbarium-tea-hazelnut").click();
  assert((await page.getByTestId("herbarium-receive-gift").count()) === 0, "repeat tea has no second gift");
  await page.keyboard.press("Escape");
  await moveVillagePlayer(page, -0.36, -0.18);
  await page.getByTestId("village-pockets").click();
  await selectPocketItem(page, "leafstamp");
  await page.getByTestId("village-install-leafstamp").click();
  await page.getByRole("dialog", { name: "Aménager", exact: true }).waitFor();
  await page.keyboard.press("r");
  await page.keyboard.press("Enter");
  await page.getByTestId("village-panel").waitFor({ state: "hidden" });
  await page.waitForFunction(() =>
    JSON.parse(localStorage.getItem("jelly-text-draft-v1")).objects.some((o) => o.decorItem === "leafstamp:1"),
  );
  await shot(page, "04b-cachet-expose");
  await page.keyboard.press("Meta+z");
  await page.waitForFunction(
    () => !JSON.parse(localStorage.getItem("jelly-text-draft-v1")).objects.some((o) => o.decorItem === "leafstamp:1"),
  );
  await page.keyboard.press("Meta+Shift+z");
  await page.waitForFunction(() =>
    JSON.parse(localStorage.getItem("jelly-text-draft-v1")).objects.some((o) => o.decorItem === "leafstamp:1"),
  );
  const decorated = await page.evaluate(() => JSON.parse(localStorage.getItem("jelly-text-draft-v1"))),
    url = await encodeShareLink(decorated, new URL(base));
  // Release the old WebGPU scene before loading the independent visitor, as review-game does.
  await page.close();
  const context = await browser.newContext(),
    shared = await context.newPage();
  report.pagesDuringShare = browser.contexts().flatMap((c) => c.pages()).length;
  shared.on("pageerror", (e) => report.errors.push(String(e)));
  await shared.goto(url);
  await ready(shared);
  await shared.getByRole("button", { name: "Ouvrir", exact: true }).click();
  await shared.waitForFunction(() =>
    JSON.parse(localStorage.getItem("jelly-text-draft-v1") ?? "null")?.objects.some(
      (o) => o.decorItem === "leafstamp:1",
    ),
  );
  assert(
    Object.keys((await saved(shared)).herbarium.observations).length === 0,
    "shared stamp does not transfer private observations",
  );
  await shot(shared, "04c-cachet-partage");
  await context.close();

  // Touch, reduced motion, Eco and full pockets: observing must still complete the walk.
  for (const width of [390, 320]) {
    const mobileDoc = createVillageDocument();
    mobileDoc.objects[0].position = [leaves[0].x, 0.22, leaves[0].z];
    const mobileSave = initialVillage(date);
    mobileSave.collected = dailyPickups(mobileSave.day, mobileDoc).map((p) => p.id);
    mobileSave.pockets = Array.from({ length: 20 }, () => ({ item: "sugar", quantity: 10 }));
    const mobile = await freshVillage(browser, base, report, {
      doc: mobileDoc,
      date,
      save: mobileSave,
      touch: true,
      quality: "eco",
      viewport: { width, height: width === 320 ? 640 : 844 },
    });
    await mobile.emulateMedia({ reducedMotion: "reduce" });
    await mobile.getByTestId("tool-explore").tap();
    for (const leaf of leaves) {
      await moveVillagePlayer(mobile, leaf.x, leaf.z);
      await mobile.getByTestId("village-target").filter({ hasText: "Observer" }).waitFor();
      await mobile.getByTestId("village-action").tap();
      if (leaf.id === "river") {
        await mobile.getByTestId("herbarium-gather").tap();
        assert(
          (await mobile.getByTestId("village-panel").textContent()).includes("poches sont pleines"),
          "full bag gives persistent explanation",
        );
      }
      await mobile.getByTestId("herbarium-open-notebook").tap();
      const metrics = await mobile.getByTestId("village-panel").evaluate((p) => {
        const r = p.getBoundingClientRect();
        return {
          left: r.left,
          right: r.right,
          bottom: r.bottom,
          overflow: document.documentElement.scrollWidth - innerWidth,
          small: [...p.querySelectorAll("button")]
            .filter((b) => b.getClientRects().length)
            .filter((b) => b.getBoundingClientRect().height < 44 || b.getBoundingClientRect().width < 44).length,
        };
      });
      assert(
        metrics.left >= 0 &&
          metrics.right <= width &&
          metrics.bottom <= mobile.viewportSize().height &&
          metrics.overflow === 0 &&
          !metrics.small,
        "notebook fits touch viewport with 44px controls",
      );
      await mobile.getByTestId("village-close").tap();
    }
    await mobile.getByTestId("village-herbarium").tap();
    await mobile.getByTestId("herbarium-cup").waitFor();
    await mobile.getByTestId("herbarium-cup").scrollIntoViewIfNeeded();
    await mobile.evaluate(() => getSelection()?.removeAllRanges());
    await shot(mobile, `05-carnet-tactile-${width}`);
    await mobile.getByTestId("village-close").tap();
    await moveVillagePlayer(mobile, HERBARIUM_TEA.x, HERBARIUM_TEA.z);
    await mobile.getByTestId("village-action").tap();
    await mobile.getByTestId("herbarium-tea-hazelnut").tap();
    await mobile.getByTestId("herbarium-receive-gift").tap();
    const bag = await flushed(mobile, (s) => !!s.pending.some((p) => p.item === "leafstamp"));
    assert(bag.herbarium.souvenir && bag.pockets.length === 20, "full pockets keep progress and queue stamp");
    await shot(mobile, `06-cadeau-au-courrier-${width}`);
    if (width === 390) {
      await mobile.getByTestId("village-close").tap();
      await mobile.getByTestId("village-pockets").tap();
      await mobile.getByTestId("pocket-slot-0").tap();
      for (let n = 0; n < 10; n++) await mobile.getByTestId("village-drop-0").tap();
      await mobile.getByTestId("village-close").tap();
      await mobile.getByTestId("village-options").tap();
      await mobile.getByRole("button", { name: "Lire le courrier", exact: true }).tap();
      await mobile.getByRole("button", { name: "Récupérer Cachet de feuille × 1", exact: true }).tap();
      await flushed(mobile, (s) => !s.pending.length);
      assert(
        (await saved(mobile)).pockets.some((p) => p.item === "leafstamp"),
        "queued gift reclaimed through real mailbox UI",
      );
    }
    await mobile.close();
  }
  // Off-season replay is explicit and keeps the composition and clock intact.
  const winterDoc = createVillageDocument(),
    winterDate = new Date("2026-12-02T10:00:00+01:00");
  const winter = await freshVillage(browser, base, report, { doc: winterDoc, date: winterDate });
  await winter.getByTestId("village-herbarium").click();
  await winter.getByTestId("notebook-praline").click();
  await winter.getByTestId("herbarium-start").click();
  await winter.getByTestId("village-close").click();
  await winter.waitForFunction(
    () => JSON.parse(document.querySelector("canvas[data-engine]").dataset.herbariumLeaves).length === 3,
  );
  assert((await saved(winter)).day === "2026-12-02", "souvenir walk preserves current day");
  await shot(winter, "07-promenade-souvenir-en-hiver");
  await winter.close();
  // With the book completed, the adjacent tea room must not steal the fishing action.
  const fishDoc = createVillageDocument(),
    fishDate = new Date("2026-10-24T02:00:00+02:00"),
    fishSave = initialVillage(fishDate);
  fishSave.herbarium.started = true;
  for (const leaf of leaves) fishSave.herbarium.observations[leaf.id] = fishSave.day;
  fishSave.pockets = [{ item: "rod", quantity: 1 }];
  fishSave.collected = dailyPickups(fishSave.day, fishDoc).map((p) => p.id);
  fishDoc.objects[0].position = [0.16 * K, 0.22, -0.02 * K - 0.065];
  const fisher = await freshVillage(browser, base, report, { doc: fishDoc, date: fishDate, save: fishSave });
  await fisher.getByTestId("tool-explore").click();
  await inHand(fisher, "Pêcher");
  await fisher.keyboard.press("e");
  await fisher.waitForFunction(() => document.querySelector("canvas[data-engine]").dataset.villageFishing === "bite");
  await fisher.keyboard.press("e");
  await shot(fisher, "08-peche-pres-du-salon");
  await approach(fisher, fishDoc, HERBARIUM_TEA, report);
  await fisher.getByTestId("village-target").filter({ hasText: "goûter" }).waitFor();
  await fisher.keyboard.press("e");
  await fisher.getByTestId("herbarium-tea-cocoa").waitFor();
  await fisher.close();
});
