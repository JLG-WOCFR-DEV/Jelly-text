// Plan 019, phase 3, lot 7: shake an island tree for its fruits, pick one up, strike a rock with the shovel.
import { review, assert, state } from "./review-012-helpers.mjs";
import { freshVillage, moveVillagePlayer, readVillageSave, waitForVillageSave, inHand } from "./village-review-kit.mjs";
import { createVillageDocument } from "../src/app/scene.ts";
import { initialVillage } from "#sim/store.ts";
import { dailyPickups } from "#sim/items.ts";
import { fallenFruit, fruitTrees, islandRocks } from "#world/harvest.ts";
import { goldenRock, ROCK_HITS } from "#sim/orchard.ts";
import { townIsland, tileOf, levelAt } from "#world/island.ts";
await review("village-orchard", async ({ browser, base, report, shot }) => {
  const doc = createVillageDocument(),
    date = new Date("2026-10-22T10:00:00+02:00"),
    save = initialVillage(date),
    island = townIsland();
  save.pockets = [{ item: "shovel", quantity: 1 }];
  save.collected = dailyPickups(save.day, doc).map((p) => p.id);
  // A tree on a plateau, to check heights, and a plain rock on the meadow.
  // A side of the trunk well inside the plateau: the mascot must not slip off its edge.
  const onTop = (x, z) => {
    const t = tileOf(island, x, z);
    return t && levelAt(island, t.i, t.j) === 2;
  };
  const side = (t) =>
    [0, 1, 2, 3, 4, 5, 6, 7]
      .map((n) => ({ x: Math.sin((n * Math.PI) / 4), z: Math.cos((n * Math.PI) / 4) }))
      .find((d) => [0.04, 0.07, 0.11, 0.15].every((r) => onTop(t.x + d.x * r, t.z + d.z * r)));
  const tree = fruitTrees(island).find((t) => t.ground > 0.15 && side(t)),
    rocks = islandRocks(island),
    golden = goldenRock(save.day, rocks.length),
    rock = rocks.find((r, n) => n !== golden && r.ground < 0.15);
  assert(tree && rock, "a plateau tree and a meadow rock");
  report.tree = tree.id;
  report.rock = rock.id;
  const page = await freshVillage(browser, base, report, { doc, date, save });
  const dir = side(tree),
    near = { x: tree.x + dir.x * 0.07, z: tree.z + dir.z * 0.07 };
  report.near = near;
  await moveVillagePlayer(page, near.x, near.z, tree.ground + 0.06);
  await page.waitForTimeout(500);
  report.mascot = (await state(page)).mascot;
  assert(
    Math.abs(Number(report.mascot.split(",")[1]) - tree.ground) < 0.05,
    `the mascot stands on the plateau (${report.mascot})`,
  );
  assert(JSON.parse((await state(page)).villageOrchard).includes(tree.id), "the tree bears fruit");
  await shot(page, "01-arbre-en-fruits");
  const before = Number((await state(page)).villagePickups);
  await page.getByTestId("village-target").filter({ hasText: "Secouer l’arbre ·" }).waitFor();
  await page.keyboard.press("e");
  await page.waitForTimeout(300);
  let bag = await waitForVillageSave(page, (s) => s.orchard?.shaken?.[tree.id] === save.day);
  const after = await state(page);
  assert(
    !JSON.parse(after.villageOrchard).includes(tree.id) && Number(after.villagePickups) === before + 3,
    `three fruits fell (${before} → ${after.villagePickups})`,
  );
  await shot(page, "02-fruits-tombes");
  for (const [n, fruit] of fallenFruit(tree, save.day).entries()) {
    await moveVillagePlayer(page, fruit.x, fruit.z, tree.ground + 0.06);
    await page.getByTestId("village-target").filter({ hasText: "Ramasser" }).waitFor();
    await page.keyboard.press("e");
    bag = await waitForVillageSave(page, (s) => s.collected.includes(fruit.id));
    assert(
      bag.pockets.find((p) => p.item === tree.fruit)?.quantity === n + 1,
      `fruit ${n + 1} was picked up (${tree.fruit})`,
    );
  }
  await moveVillagePlayer(page, near.x, near.z, tree.ground + 0.06);
  await page
    .getByTestId("village-target")
    .filter({ hasText: /^Secouer l’arbre$/ })
    .waitFor();
  await page.keyboard.press("e");
  await page.waitForTimeout(300);
  assert(
    (await readVillageSave(page)).pockets.find((p) => p.item === tree.fruit)?.quantity === 3,
    "a shaken tree has nothing left to give",
  );
  await moveVillagePlayer(page, rock.x, rock.z + rock.radius + 0.03);
  const strike = await inHand(page, "Frapper le rocher");
  await shot(page, "03-rocher");
  for (let n = 0; n < ROCK_HITS; n++) {
    await strike.waitFor();
    await page.keyboard.press("e");
    await waitForVillageSave(page, (s) => s.daily[`rock:${rock.id}`] === n + 1);
  }
  await page.getByTestId("village-target").filter({ hasText: "épuisé" }).waitFor();
  await page.keyboard.press("e");
  await page.waitForTimeout(300);
  bag = await readVillageSave(page);
  assert(
    bag.daily[`rock:${rock.id}`] === ROCK_HITS &&
      bag.pockets
        .filter((p) => ["gum-shard", "sugar", "berlingot"].includes(p.item))
        .reduce((n, p) => n + p.quantity, 0) === ROCK_HITS,
    "three strikes, three finds, no fourth",
  );
  await shot(page, "04-rocher-epuise");
  report.finds = bag.pockets.map((p) => `${p.item}×${p.quantity}`);
});
