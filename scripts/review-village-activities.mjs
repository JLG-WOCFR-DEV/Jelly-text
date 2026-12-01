import { review, assert, state } from "./review-012-helpers.mjs";
import { freshVillage, moveVillagePlayer, readVillageSave, inHand } from "./village-review-kit.mjs";
import { createVillageDocument } from "../src/app/scene.ts";
import { initialVillage } from "#sim/store.ts";
import { dailyPickups, dryPoint } from "#sim/items.ts";
import { hash } from "#sim/clock.ts";
import { CAST_REACH, fishShadows } from "#world/shadows.ts";
import { NET_REACH } from "#world/bugs.ts";
import { habitatOf, habitats } from "#world/habitats.ts";
import { beachShells } from "#world/finds.ts";
import { unassessedFossil } from "#sim/critters.ts";
import { townIsland, tileOf, groundAt } from "#world/island.ts";
import { TOWN, TOWN_SCALE as K } from "../src/physics/town-layout.ts";
await review("village-activities", async ({ browser, base, report, shot }) => {
  const doc = createVillageDocument(),
    tree = TOWN.trees[6];
  let date, save, marker;
  const clear = (p) =>
    !TOWN.trees.some((t) => Math.hypot(p.x - t[0] * K, p.z - t[1] * K) < 0.13) &&
    !TOWN.buildings
      .filter((b) => ["hall", "bakery", "patisserie"].includes(b.id))
      .some((b) => Math.hypot(p.x - (b.x + b.w * 0.3) * K, p.z - (b.z + b.d / 2 + 0.04) * K) < 0.2);
  for (let d = 22; d <= 31; d++) {
    date = new Date(2026, 9, d, 10);
    save = initialVillage(date);
    const items = dailyPickups(save.day, doc);
    marker = items[hash(save.day) % items.length];
    if (clear(marker)) break;
  }
  save.pockets = [
    { item: "rod", quantity: 1 },
    { item: "net", quantity: 1 },
    { item: "shovel", quantity: 1 },
  ];
  save.tools.held = "net";
  save.collected = dailyPickups(save.day, doc).map((p) => p.id);
  doc.objects[0].position = [tree[0] * K + 0.09, 0.22, tree[1] * K];
  const page = await freshVillage(browser, base, report, { doc, date, save });
  await page.getByTestId("tool-explore").click();
  await page.getByTestId("village-target").filter({ hasText: "Secouer" }).waitFor();
  await page.keyboard.press("e");
  await page.waitForTimeout(250);
  assert(Number((await state(page)).villagePickups) >= 1, "cotton fell from tree");
  await shot(page, "01-arbre-secoue");
  // Fishing at a shadow, from the bank behind it.
  const fishState = async () => {
    const d = await state(page);
    return { shadows: JSON.parse(d.villageShadows || "[]"), yaw: Number(d.mascot.split(",")[3]) };
  };
  const { shadows, yaw } = await fishState();
  report.shadows = shadows.length;
  assert(
    shadows.length >= 12 && ["sea", "mouth", "river"].every((p) => shadows.some((s) => s.place === p)),
    `shadows swim in the sea, the mouths and the river (${shadows.length})`,
  );
  // The town's river first, then any shore: the bank must lie behind the shadow as the mascot faces.
  const island = townIsland(),
    inTown = (s) => {
      const t = tileOf(island, s.x, s.z);
      return groundAt(island, t.i, t.j) === "town";
    };
  const ranked = [...fishShadows(habitats(island), save.day, 10)].sort((a, b) => Number(inTown(b)) - Number(inTown(a)));
  let spot = null;
  for (const s of ranked)
    for (let r = 0.05; r <= CAST_REACH - 0.05 && !spot; r += 0.005) {
      const x = s.x - Math.sin(yaw) * r,
        z = s.z - Math.cos(yaw) * r;
      if (dryPoint(doc, x, z, 0.02)) spot = { shadow: s, x, z };
    }
  assert(spot, "a shadow can be fished from its bank");
  report.shadow = { id: spot.shadow.id, place: spot.shadow.place, size: spot.shadow.size, catch: spot.shadow.catch };
  await moveVillagePlayer(page, spot.x, spot.z);
  // Plan 020, C3: nobody fishes with the net in hand. Over a shadow, the key first offers the rod.
  const target = page.getByTestId("village-target"),
    cast = target.filter({ hasText: "Pêcher ·" });
  await target.filter({ hasText: "Prendre · canne à guimauves" }).waitFor();
  assert(
    (await state(page)).heldTool === "net" && !(await cast.count()),
    "net in hand at the water: no fishing, the rod is offered",
  );
  await target.locator("img").evaluate((i) => i.decode());
  assert(
    (await target.locator("img").getAttribute("src")).includes("/rod"),
    "Prendre shows the proposed rod beside its text",
  );
  await page.waitForTimeout(600);
  await shot(page, "02a-filet-en-main");
  await page.keyboard.press("e");
  await page.getByTestId("announcer").filter({ hasText: "Canne à guimauves en main" }).waitFor();
  await cast.waitFor();
  await cast.locator("img").evaluate((i) => i.decode());
  assert((await cast.locator("img").getAttribute("src")).includes("/rod"), "Pêcher shows the held rod beside its text");
  report.label = await cast.textContent();
  assert(
    (await state(page)).heldTool === "rod" && (await state(page)).toolGesture === "",
    "the rod is in hand, and taking it is no gesture",
  );
  assert(/ombre/.test(report.label), `the target names the shadow's size (${report.label})`);
  await shot(page, "02-ombre-en-vue");
  await page.keyboard.press("e");
  await page.waitForFunction(() => document.querySelector("canvas[data-engine]").dataset.villageFishing === "bite");
  await shot(page, "03-touche");
  assert((await state(page)).toolGesture === "rod:1", "casting swings the rod");
  await page.getByTestId("announcer").filter({ hasText: "La prise est repartie" }).waitFor();
  assert(
    (await fishState()).shadows.some((s) => s.id === spot.shadow.id),
    "a missed strike leaves the shadow",
  );
  await cast.waitFor();
  await page.keyboard.press("e");
  await page.waitForFunction(() => document.querySelector("canvas[data-engine]").dataset.villageFishing === "bite");
  await page.keyboard.press("e");
  await page.waitForTimeout(300);
  await shot(page, "04-prise-reussie");
  let bag = await readVillageSave(page);
  assert(
    bag.pockets.some((p) => p.item === spot.shadow.catch) && bag.collection[spot.shadow.catch],
    `the shadow's catch entered the pockets (${spot.shadow.catch})`,
  );
  assert(!(await fishState()).shadows.some((s) => s.id === spot.shadow.id), "the caught shadow is gone");
  // A bug of the hour, netted from dry ground within the net's reach: in October at 10 h, ants and gnats wait by the town's benches.
  const bugs = JSON.parse((await state(page)).villageBugs || "[]");
  report.bugs = bugs.length;
  assert(bugs.length >= 8 && bugs.some((b) => b.place === "town"), `bugs are out in the morning (${bugs.length})`);
  let net = null;
  for (const b of bugs.filter((b) => b.pose === "resting" && b.place === "town"))
    for (let r = 0.04; r <= NET_REACH - 0.02 && !net; r += 0.01)
      for (let a = 0; a < 16 && !net; a++) {
        const x = b.x + Math.cos((a * Math.PI) / 8) * r,
          z = b.z + Math.sin((a * Math.PI) / 8) * r;
        if (dryPoint(doc, x, z, 0.02) && clear({ x, z })) net = { bug: b, x, z };
      }
  assert(net, "a town bug can be reached from dry ground");
  report.bug = { id: net.bug.id, catch: net.bug.catch };
  await moveVillagePlayer(page, net.x, net.z);
  await inHand(page, "Attraper");
  assert((await state(page)).heldTool === "net", "over a bug the net is taken back");
  const swings = Number((await state(page)).toolGesture.split(":")[1]);
  await page.keyboard.press("e");
  await page.waitForFunction(
    (n) => document.querySelector("canvas[data-engine]").dataset.toolGesture === `net:${n + 1}`,
    swings,
  );
  await page.waitForTimeout(300);
  await shot(page, "05-insecte-attrape");
  bag = await readVillageSave(page);
  const netted = bag.pockets.find((p) => bugs.some((b) => b.catch === p.item));
  assert(netted && bag.collection[netted.item], "a netted bug entered the pockets and the collection");
  assert(
    Object.keys(bag.daily).some((k) => k.startsWith("bug:")),
    "the netted bug is gone for the day",
  );
  // A fossil under a crack in the meadow, dug with the shovel; then a shell picked up on the beach.
  const digs = JSON.parse((await state(page)).villageDigs || "[]");
  report.digs = digs.length;
  assert(digs.length === 4, `four fossil cracks with a shovel in the pockets (${digs.length})`);
  const flying = JSON.parse((await state(page)).villageBugs || "[]"),
    crack = digs.find(
      (d) =>
        habitatOf(habitats(island), d.x, d.z) === "meadow" &&
        dryPoint(doc, d.x, d.z, 0.02) &&
        !flying.some((b) => Math.hypot(b.x - d.x, b.z - d.z) < 0.14),
    );
  assert(crack, "a crack lies in a meadow");
  await moveVillagePlayer(page, crack.x, crack.z);
  await inHand(page, "fissure");
  await page.keyboard.press("e");
  await page.waitForTimeout(300);
  await shot(page, "06-fossile");
  bag = await readVillageSave(page);
  const fossil = bag.pockets.map((p) => unassessedFossil(p.item)).find(Boolean);
  assert(
    fossil && bag.daily[`dig:${crack.id}`] && !bag.collection[fossil],
    "the fossil came up, still to be assessed, and its crack is dug",
  );
  report.fossil = fossil;
  assert(!JSON.parse((await state(page)).villageDigs).some((d) => d.id === crack.id), "the dug crack is gone");
  const shell = beachShells(habitats(island), save.day).find((p) => dryPoint(doc, p.x, p.z, 0.02));
  assert(shell, "a shell lies on dry sand");
  await moveVillagePlayer(page, shell.x, shell.z);
  await page.keyboard.press("e");
  await page.waitForTimeout(300);
  await shot(page, "07-coquillage");
  bag = await readVillageSave(page);
  assert(
    bag.pockets.some((p) => p.item === shell.item) && bag.collected.includes(shell.id),
    `the shell was picked up (${shell.item})`,
  );
  report.shell = shell.item;
  await moveVillagePlayer(page, marker.x, marker.z);
  await inHand(page, "Déterrer");
  await page.keyboard.press("e");
  await page.waitForTimeout(300);
  await shot(page, "08-tresor");
  bag = await readVillageSave(page);
  assert(
    bag.pockets.some((p) => p.item === "treasure"),
    "daily treasure",
  );
  report.day = save.day;
});
