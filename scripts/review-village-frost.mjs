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
import { FROST_APPROACHES } from "#sim/frost.ts";
import { WalkPlacement, HERBARIUM_TEA } from "#world/herbarium-placement.ts";
import { dailyPickups } from "#sim/items.ts";
import { NavGrid } from "#world/navgrid.ts";
import { TOWN, TOWN_SCALE as K } from "../src/physics/town-layout.ts";
import { encodeShareLink } from "../src/services/share-link.ts";

const saved = readVillageSave;
const frostReady = (page) =>
  page.waitForFunction(() => document.querySelector("canvas[data-engine]").dataset.frostPlacement === "ready");
async function approach(page, doc, to, report) {
  const [x, , z] = (await state(page)).mascot.split(",").map(Number),
    route = new NavGrid(doc).path({ x, z }, to);
  assert(route.length, "a walking route reaches the facade");
  for (const p of route) {
    const trace = [];
    await walkTownTo(page, [p.x / K, p.z / K], { tolerance: 0.012, maxSteps: 130, hopOverObstacles: true, trace });
    report.walks.push({ to: p, last: trace.at(-1) });
  }
}
async function observe(page, touch = false) {
  for (let n = 0; n < 3 && (await page.getByTestId("village-target").textContent()).includes("Ramasser"); n++)
    await page.keyboard.press("e");
  await page.getByTestId("village-target").filter({ hasText: "Observer" }).waitFor();
  if (touch) await page.getByTestId("village-action").tap();
  else await page.keyboard.press("e");
  if (await page.getByTestId("walk-choose-frost").isVisible()) await page.getByTestId("walk-choose-frost").click();
  await page.getByTestId("frost-open-notebook").waitFor();
}
await review("village-frost", async ({ browser, base, report, shot }) => {
  report.walks = [];
  const date = new Date("2026-12-02T10:00:00+01:00"),
    doc = createVillageDocument(),
    points = new WalkPlacement(FROST_APPROACHES).resolve(doc),
    at = (id) => points.find((p) => p.id === id),
    save = initialVillage(date);
  doc.objects[0].position = [at("bakery").x, 0.22, at("bakery").z];
  save.collected = dailyPickups(save.day, doc).map((p) => p.id);
  const page = await freshVillage(browser, base, report, { date, doc, save });
  await frostReady(page);
  await page.getByTestId("tool-explore").click();
  await shot(page, "01-cristaux-sur-les-fenetres");
  await observe(page);
  assert((await saved(page)).frost.observations.bakery, "observation is written immediately");
  await page.getByTestId("frost-open-notebook").focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  assert(
    await page.getByTestId("village-panel").evaluate((p) => p.contains(document.activeElement)),
    "notebook retains keyboard focus",
  );
  await page.keyboard.press("Escape");
  await page.reload();
  await ready(page);
  await frostReady(page);
  await page.getByTestId("village-herbarium").click();
  assert(
    (await page.getByTestId("frost-pages").textContent()).includes("Observée le 2026-12-02"),
    "partial crystal page reloads and winter opens the right notebook",
  );
  await page.keyboard.press("Escape");
  await setVillageDate(page, new Date("2026-12-03T10:00:00+01:00"));
  await page.waitForFunction(() => document.querySelector("[data-testid=village-banner]").dataset.day === "2026-12-03");
  if ((await state(page)).tool !== "explore") await page.getByTestId("tool-explore").click();
  await approach(page, doc, at("patisserie"), report);
  await observe(page);
  await page.getByTestId("frost-open-notebook").click();
  await page.getByTestId("frost-match-bakery-patisserie").click();
  assert(
    !(await saved(page)).frost.matched &&
      (await page.getByTestId("frost-comparison-message").textContent()).includes("quatre branches"),
    "wrong comparison explains the shape without losing observations",
  );
  await shot(page, "02-comparer-deux-cristaux-differents");
  await page.keyboard.press("Escape");
  await approach(page, doc, at("tea"), report);
  await observe(page);
  await page.getByTestId("frost-open-notebook").click();
  await page.getByTestId("frost-match-bakery-tea").click();
  await page.getByTestId("frost-matched").scrollIntoViewIfNeeded();
  await shot(page, "03-les-deux-etoiles-reconnues");
  await page.keyboard.press("Escape");
  await approach(page, doc, HERBARIUM_TEA, report);
  await page.getByTestId("village-target").filter({ hasText: "pause du givre" }).waitFor();
  await page.keyboard.press("e");
  await page.getByTestId("frost-ritual-cocoa").click();
  assert((await saved(page)).frost.ritual?.kind === "cocoa", "ritual is durable before receiving the gift");
  await page.reload();
  await ready(page);
  await frostReady(page);
  await moveVillagePlayer(page, HERBARIUM_TEA.x, HERBARIUM_TEA.z);
  await page.keyboard.press("e");
  await page.getByTestId("frost-receive-gift").click();
  const completed = (await saved(page)).frost;
  assert(
    completed.souvenir &&
      (await saved(page)).pockets.filter((p) => p.item === "frostlantern").reduce((n, p) => n + p.quantity, 0) === 1,
    "one lantern after resuming the ritual",
  );
  await page.getByTestId("frost-ritual-light").click();
  assert(
    !(await page.getByTestId("frost-receive-gift").count()) && (await saved(page)).frost.ritual.kind === "cocoa",
    "repeat ritual preserves first pause and gives no second souvenir",
  );
  await shot(page, "04-cacao-et-lanterne");
  await page.keyboard.press("Escape");
  await moveVillagePlayer(page, -0.36, -0.18);
  await page.getByTestId("village-pockets").click();
  await selectPocketItem(page, "frostlantern");
  await page.getByTestId("village-install-frostlantern").click();
  await page.getByRole("dialog", { name: "Aménager", exact: true }).waitFor();
  await page.keyboard.press("r");
  await page.keyboard.press("Enter");
  await page.getByTestId("village-panel").waitFor({ state: "hidden" });
  await page.waitForFunction(() =>
    JSON.parse(localStorage.getItem("jelly-text-draft-v1")).objects.some((o) => o.decorItem === "frostlantern:1"),
  );
  await shot(page, "05-lanterne-givree-exposee");
  await page.keyboard.press("Meta+z");
  await page.waitForFunction(
    () =>
      !JSON.parse(localStorage.getItem("jelly-text-draft-v1")).objects.some((o) => o.decorItem === "frostlantern:1"),
  );
  await page.keyboard.press("Meta+Shift+z");
  await page.waitForFunction(() =>
    JSON.parse(localStorage.getItem("jelly-text-draft-v1")).objects.some((o) => o.decorItem === "frostlantern:1"),
  );
  const decorated = await page.evaluate(() => JSON.parse(localStorage.getItem("jelly-text-draft-v1"))),
    url = await encodeShareLink(decorated, new URL(base));
  // Release the old WebGPU scene before loading the independent visitor, as review-game does.
  await page.close();
  const context = await browser.newContext(),
    visitor = await context.newPage();
  report.pagesDuringShare = browser.contexts().flatMap((c) => c.pages()).length;
  visitor.on("pageerror", (e) => report.errors.push(String(e)));
  await visitor.goto(url);
  await ready(visitor);
  await visitor.getByRole("button", { name: "Ouvrir", exact: true }).click();
  await visitor.waitForFunction(() =>
    JSON.parse(localStorage.getItem("jelly-text-draft-v1") ?? "null")?.objects.some(
      (o) => o.decorItem === "frostlantern:1",
    ),
  );
  assert(
    !Object.keys((await saved(visitor)).frost.observations).length,
    "sharing the lamp does not import private crystal observations",
  );
  await context.close();

  for (const width of [390, 320]) {
    const mobileDoc = createVillageDocument(),
      mobileSave = initialVillage(date);
    mobileSave.collected = dailyPickups(mobileSave.day, mobileDoc).map((p) => p.id);
    mobileSave.pockets = Array.from({ length: 20 }, () => ({ item: "sugar", quantity: 10 }));
    mobileDoc.objects[0].position = [at("bakery").x, 0.22, at("bakery").z];
    const mobile = await freshVillage(browser, base, report, {
      doc: mobileDoc,
      date,
      save: mobileSave,
      touch: true,
      quality: "eco",
      viewport: { width, height: width === 320 ? 640 : 844 },
    });
    await mobile.emulateMedia({ reducedMotion: "reduce" });
    await frostReady(mobile);
    await mobile.getByTestId("tool-explore").tap();
    for (const id of ["bakery", "tea"]) {
      await moveVillagePlayer(mobile, at(id).x, at(id).z);
      await observe(mobile, true);
      await mobile.getByTestId("frost-open-notebook").tap();
      if (id === "bakery") await mobile.getByTestId("village-close").tap();
    }
    await mobile.getByTestId("frost-match-bakery-tea").tap();
    await mobile.getByTestId("frost-matched").waitFor();
    const metrics = await mobile.getByTestId("village-panel").evaluate((p) => {
      const r = p.getBoundingClientRect();
      return {
        left: r.left,
        right: r.right,
        bottom: r.bottom,
        overflow: document.documentElement.scrollWidth - innerWidth,
        small: [...p.querySelectorAll("button")]
          .filter((b) => b.getClientRects().length)
          .filter((b) => b.getBoundingClientRect().width < 44 || b.getBoundingClientRect().height < 44).length,
      };
    });
    assert(
      metrics.left >= 0 &&
        metrics.right <= width &&
        metrics.bottom <= mobile.viewportSize().height &&
        !metrics.overflow &&
        !metrics.small,
      "crystal notebook fits touch viewport with 44px buttons",
    );
    await mobile.getByTestId("frost-matched").scrollIntoViewIfNeeded();
    assert(
      await mobile.getByTestId("village-close").evaluate((b) => {
        const r = b.getBoundingClientRect();
        return r.top >= 0 && r.bottom <= innerHeight;
      }),
      "Close stays in the viewport while the touch notebook scrolls",
    );
    await mobile.waitForTimeout(1000);
    await shot(mobile, `06-carnet-givre-${width}`);
    await mobile.getByTestId("village-close").tap();
    await moveVillagePlayer(mobile, HERBARIUM_TEA.x, HERBARIUM_TEA.z);
    await mobile.getByTestId("village-action").tap();
    await mobile.getByTestId("frost-ritual-light").tap();
    await mobile.getByTestId("frost-receive-gift").tap();
    assert(
      (await saved(mobile)).pending.some((p) => p.item === "frostlantern") &&
        (await saved(mobile)).pockets.length === 20,
      "full pockets queue the lantern after a touch ritual",
    );
    await shot(mobile, `07-lanterne-au-courrier-${width}`);
    if (width === 390) {
      await mobile.getByTestId("village-close").tap();
      await mobile.getByTestId("village-pockets").tap();
      await mobile.getByTestId("pocket-slot-0").tap();
      for (let n = 0; n < 10; n++) await mobile.getByTestId("village-drop-0").tap();
      await mobile.getByTestId("village-close").tap();
      await mobile.getByTestId("village-options").tap();
      await mobile.getByRole("button", { name: "Lire le courrier", exact: true }).tap();
      await mobile.getByRole("button", { name: "Récupérer Lanterne givrée × 1", exact: true }).tap();
      await waitForVillageSave(mobile, (s) => !s.pending.length);
      assert(
        (await saved(mobile)).pockets.some((p) => p.item === "frostlantern") && !(await saved(mobile)).pending.length,
        "actual mailbox UI recovers the waiting lantern",
      );
    }
    await mobile.close();
  }
  const replayDoc = createVillageDocument(),
    replayDate = new Date("2027-06-02T10:00:00+02:00"),
    replaySave = initialVillage(replayDate);
  replaySave.frost = { ...completed, replay: false };
  replaySave.pockets = [{ item: "frostlantern", quantity: 1 }];
  const replay = await freshVillage(browser, base, report, { doc: replayDoc, date: replayDate, save: replaySave });
  const before = await replay.evaluate(() => localStorage.getItem("jelly-text-draft-v1"));
  await replay.getByTestId("village-herbarium").click();
  await replay.getByTestId("notebook-frost").click();
  await replay.getByTestId("frost-start").click();
  await frostReady(replay);
  await replay.getByTestId("frost-return").click();
  await replay.waitForFunction(() => document.querySelector("canvas[data-engine]").dataset.frostActive === "false");
  assert(
    (await saved(replay)).day === "2027-06-02" &&
      (await saved(replay)).frost.souvenir === completed.souvenir &&
      before === (await replay.evaluate(() => localStorage.getItem("jelly-text-draft-v1"))),
    "explicit replay and return preserve the clock, composition and completed memories",
  );
  await shot(replay, "08-retour-a-la-saison-du-village");
  await replay.close();

  const bothDoc = createVillageDocument(),
    bothDate = new Date("2026-12-03T02:00:00+01:00"),
    bothSave = initialVillage(bothDate);
  bothSave.herbarium.started = true;
  bothSave.herbarium.observations = { river: bothSave.day, tree: bothSave.day, tea: bothSave.day };
  bothSave.frost.replay = true;
  bothSave.frost.observations = { bakery: bothSave.day, tea: bothSave.day };
  bothSave.frost.matched = bothSave.day;
  bothSave.pockets = [{ item: "rod", quantity: 1 }];
  bothSave.collected = dailyPickups(bothSave.day, bothDoc).map((p) => p.id);
  bothDoc.objects[0].position = [0.16 * K, 0.22, -0.02 * K - 0.065];
  const both = await freshVillage(browser, base, report, { doc: bothDoc, date: bothDate, save: bothSave });
  await frostReady(both);
  await both.getByTestId("tool-explore").click();
  await inHand(both, "Pêcher");
  await both.keyboard.press("e");
  await both.waitForFunction(() => document.querySelector("canvas[data-engine]").dataset.villageFishing === "bite");
  await both.keyboard.press("e");
  await approach(both, bothDoc, HERBARIUM_TEA, report);
  await both.getByTestId("village-target").filter({ hasText: "promenades du salon" }).waitFor();
  await both.keyboard.press("e");
  await both.getByTestId("walk-choose-praline").click();
  await both.getByTestId("herbarium-tea-cocoa").click();
  await both.keyboard.press("Escape");
  await both.keyboard.press("e");
  await both.getByTestId("walk-choose-frost").click();
  await both.getByTestId("frost-ritual-light").click();
  assert(
    (await saved(both)).herbarium.tea && (await saved(both)).frost.ritual,
    "both walks and fishing remain available at the shared tea room",
  );
  await shot(both, "09-praline-et-givre-coexistent");
  for (const [id, verb, title] of [
    ["bakery", "Acheter", "Boutique de la boulangerie"],
    ["patisserie", "Vendre", "Comptoir de la pâtisserie"],
    ["hall", "Fabriquer", "Atelier de la halle"],
  ]) {
    const b = TOWN.buildings.find((b) => b.id === id);
    await moveVillagePlayer(both, (b.x + b.w * 0.3) * K, (b.z + b.d / 2 + 0.04) * K);
    await both.getByTestId("village-target").filter({ hasText: verb }).waitFor();
    await both.keyboard.press("e");
    await both.getByRole("dialog", { name: title, exact: true }).waitFor();
    await both.keyboard.press("Escape");
  }
  await shot(both, "10-commerces-accessibles-en-hiver");
  await both.close();
});
