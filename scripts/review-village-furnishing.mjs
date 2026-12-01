import { review, assert, state, ready } from "./review-012-helpers.mjs";
import { freshVillage, moveVillagePlayer, readVillageSave, selectPocketItem } from "./village-review-kit.mjs";
import { createVillageDocument } from "../src/app/scene.ts";
import { initialVillage } from "#sim/store.ts";
import { dailyPickups } from "#sim/items.ts";
import { encodeShareLink } from "../src/services/share-link.ts";
import { TOWN, TOWN_SCALE as K } from "../src/physics/town-layout.ts";
await review("village-furnishing", async ({ browser, base, report, shot }) => {
  const doc = createVillageDocument(),
    date = new Date("2026-10-22T10:00:00+02:00"),
    save = initialVillage(date),
    hall = TOWN.buildings.find((b) => b.id === "hall");
  save.pockets = [
    { item: "sugar", quantity: 3 },
    { item: "dragee", quantity: 1 },
  ];
  save.collected = dailyPickups(save.day, doc).map((p) => p.id);
  doc.objects[0].position = [(hall.x + hall.w * 0.3) * K, 0.22, (hall.z + hall.d / 2 + 0.04) * K];
  const page = await freshVillage(browser, base, report, { doc, date, save });
  await page.getByTestId("tool-explore").click();
  await page.getByTestId("village-target").filter({ hasText: "Fabriquer" }).waitFor();
  await page.keyboard.press("e");
  await page.getByRole("button", { name: /Fabriquer · Banc en guimauve/ }).click();
  await shot(page, "01-banc-fabrique");
  await page.keyboard.press("Escape");
  await moveVillagePlayer(page, -0.36, -0.18);
  await page.keyboard.press("i");
  await selectPocketItem(page, "bench");
  await page.getByTestId("village-install-bench").click();
  await page.getByRole("dialog", { name: "Aménager", exact: true }).waitFor();
  await page.keyboard.press("r");
  await shot(page, "02-fantome-tourne");
  await page.keyboard.press("Enter");
  await page.getByTestId("village-panel").waitFor({ state: "hidden" });
  await page.waitForFunction(() =>
    JSON.parse(localStorage.getItem("jelly-text-draft-v1")).objects.some((o) => o.decorItem === "bench:1"),
  );
  const read = () => page.evaluate(() => JSON.parse(localStorage.getItem("jelly-text-draft-v1")));
  let scene = await read(),
    bench = scene.objects.find((o) => o.decorItem);
  assert(bench?.decorItem === "bench:1", "installed quarter turn serialized");
  assert(
    Math.hypot(bench.position[0] - TOWN.fountain.x * K, bench.position[2] - TOWN.fountain.z * K) < 0.4 &&
      bench.position[2] > TOWN.fountain.z * K,
    "bench installed directly in front of the fountain",
  );
  await shot(page, "03-banc-pose", { bench, state: await state(page) });
  await page.keyboard.press("Meta+z");
  await page.waitForFunction(
    () => !JSON.parse(localStorage.getItem("jelly-text-draft-v1")).objects.some((o) => o.decorItem),
  );
  assert(!(await read()).objects.some((o) => o.decorItem), "one undo removes furniture");
  await page.keyboard.press("Meta+Shift+z");
  await page.waitForFunction(() =>
    JSON.parse(localStorage.getItem("jelly-text-draft-v1")).objects.some((o) => o.decorItem),
  );
  scene = await read();
  bench = scene.objects.find((o) => o.decorItem);
  assert(bench, "redo restores furniture");
  const url = await encodeShareLink(scene, new URL(base));
  await moveVillagePlayer(page, bench.position[0], bench.position[2]);
  await page.waitForTimeout(800);
  const resting = Number((await state(page)).mascot.split(",")[1]);
  await page.keyboard.press("Space");
  let peak = resting;
  for (let i = 0; i < 6; i++) {
    await page.waitForTimeout(100);
    peak = Math.max(peak, Number((await state(page)).mascot.split(",")[1]));
  }
  await page.waitForTimeout(800);
  assert(peak > resting + 0.025, "real jump above bench");
  await shot(page, "04-saut-sur-le-banc", { resting, peak, state: await state(page) });
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);
  await page.getByTestId("village-pockets").click();
  await page.getByRole("button", { name: "Ranger · Banc en guimauve", exact: true }).click();
  await page.waitForTimeout(650);
  assert(!(await read()).objects.some((o) => o.decorItem), "ranger removes scene prop");
  const bag = await readVillageSave(page);
  assert(
    bag.pockets.some((p) => p.item === "bench"),
    "ranger refunds bench",
  );
  await shot(page, "05-banc-range");
  // Keep the link captured before rangement, then release the scene before visiting it.
  await page.close();
  const context = await browser.newContext(),
    shared = await context.newPage();
  report.pagesDuringShare = browser.contexts().flatMap((c) => c.pages()).length;
  shared.on("pageerror", (e) => report.errors.push(String(e)));
  await shared.goto(url);
  await ready(shared);
  await shared.getByRole("button", { name: "Ouvrir", exact: true }).click();
  await shared.waitForFunction(() =>
    JSON.parse(localStorage.getItem("jelly-text-draft-v1") ?? "null")?.objects.some((o) => o.decorItem),
  );
  await shot(shared, "06-lien-contexte-neuf", { state: await state(shared) });
  const imported = await shared.evaluate(() => JSON.parse(localStorage.getItem("jelly-text-draft-v1")));
  assert(
    imported.objects.some((o) => o.decorItem === "bench:1"),
    "shared scene carries installed bench without village save",
  );
  await context.close();
  report.shareCharacters = url.length;
});
