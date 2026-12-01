// 020 C1: actual game pockets and all six collection rooms; loading and secret fossils included.
import { review, assert } from "./review-012-helpers.mjs";
import { freshVillage } from "./village-review-kit.mjs";
import { initialVillage } from "#sim/store.ts";
import { ITEMS, itemName } from "#sim/items.ts";
import { CRITTERS, unassessed } from "#sim/critters.ts";
import { PLANT_IDS } from "#sim/plants.ts";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
const gameBase = (base) => new URL("apps/game/", base).href;
await review("village-icons", async ({ browser, base, out, report, shot }) => {
  const date = new Date("2026-10-22T10:00:00+02:00"),
    save = initialVillage(date),
    ids = [...ITEMS.map((i) => i.id), ...CRITTERS.map((c) => c.id), ...PLANT_IDS];
  const fossil = CRITTERS.find((c) => c.kind === "fossil");
  const samples = [
    "sugar",
    "feather",
    "rod",
    "net",
    "shovel",
    "watering-can",
    "bench",
    "biscuit-leaf",
    "leafstamp",
    "frostlantern",
    ...["fish", "bug", "fossil", "shell"].map((kind) => CRITTERS.find((c) => c.kind === kind).id),
    PLANT_IDS[0],
    PLANT_IDS.at(-1),
    unassessed(fossil.id),
  ];
  save.pockets = samples.map((item, i) => ({ item, quantity: (i % 3) + 1 }));
  for (const id of ids) save.collection[id] = save.day;
  const page = await freshVillage(browser, gameBase(base), report, { date, save });
  await page.keyboard.press("i");
  const panel = page.getByTestId("village-panel");
  const decode = async (locator) => {
    await locator.evaluateAll(async (images) => {
      for (const img of images) {
        img.loading = "eager";
        await img.decode();
      }
    });
    assert(
      await locator.evaluateAll((images) =>
        images.every((img) => img.naturalWidth === 128 && img.naturalHeight === 128 && img.alt === ""),
      ),
      "all decorative portraits decode at their native size",
    );
  };
  const portraits = panel.locator("img.village-preview");
  await decode(portraits);
  assert(
    (await portraits.count()) === samples.length,
    "every pocket entry has a picture, including plants and unknown fossils",
  );
  assert((await panel.locator(".village-portrait").count()) === 0, "no letter portraits remain");
  const secret = panel.locator(`[data-item="${unassessed(fossil.id)}"]`);
  assert(
    (await secret.textContent()).includes("Fossile à expertiser") &&
      (await secret.locator("img").getAttribute("src")).includes("/unassessed.png"),
    "an unassessed fossil has the common secret image",
  );
  await shot(page, "01-poches-illustrees");
  report.pockets = await portraits.evaluateAll((images) =>
    images.map((i) => ({ src: i.getAttribute("src"), width: i.naturalWidth })),
  );
  await page.keyboard.press("Escape");
  await page.getByTestId("village-collection").click();
  report.rooms = [];
  const catalogue = [];
  for (const room of ["items", "fish", "bug", "fossil", "shell", "plants"]) {
    await page.getByTestId(`collection-${room}`).click();
    const grid = page.getByTestId("collection-room"),
      images = grid.locator("img.village-preview");
    await decode(images);
    const expected =
      room === "items"
        ? ITEMS.map((i) => i.id)
        : room === "plants"
          ? PLANT_IDS
          : CRITTERS.filter((c) => c.kind === room).map((c) => c.id);
    assert((await images.count()) === expected.length, `${room}: every discovered entry has a picture`);
    for (const id of expected) {
      const row = grid.locator(`[data-item="${id}"],[data-species="${id}"]`);
      assert((await row.textContent()).includes(itemName(id)), `${id}: the name accompanies its image`);
      const src = await row.locator("img").getAttribute("src");
      assert(src.includes("/" + id.replaceAll(":", "-") + ".png"), `${id}: its own portrait is used`);
      catalogue.push({ id, name: itemName(id), src });
    }
    report.rooms.push({ room, count: expected.length });
    await shot(page, `02-${room}`);
  }
  await page.setViewportSize({ width: 320, height: 740 });
  await page.getByTestId("collection-plants").click();
  assert(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    "collection does not overflow at 320 px",
  );
  await shot(page, "03-plantes-320");
  await page.close();
  // A second, undiscovered village must not reveal a species or its portrait.
  const empty = await freshVillage(browser, gameBase(base), report, { date, save: initialVillage(date) });
  await empty.getByTestId("village-collection").click();
  await empty.getByTestId("collection-fish").click();
  assert(
    (await empty.getByTestId("collection-room").locator("img").count()) === 0,
    "undiscovered fish have no revealing portraits",
  );
  assert(
    !(await empty.getByTestId("collection-room").textContent()).includes(CRITTERS[0].name),
    "undiscovered names stay hidden",
  );
  await empty.close();
  // A contact sheet of all delivered PNGs, independent of the world camera.
  const sheet = await browser.newPage({ viewport: { width: 1200, height: 900 }, deviceScaleFactor: 1 });
  await sheet.goto(new URL("apps/game/icon-studio.html", base).href);
  await sheet.waitForFunction(() => !!window.iconStudio);
  await sheet.evaluate(() => window.iconStudio.dispose());
  await sheet.setContent(
    '<html lang="fr"><style>body{margin:16px;background:#f3f1eb;color:#252a24;font:11px system-ui}main{display:grid;grid-template-columns:repeat(10,1fr);gap:8px}figure{margin:0;text-align:center;min-width:0}img{width:88px;height:88px;object-fit:contain}figcaption{height:32px}</style><main></main></html>',
  );
  await sheet.evaluate(
    (entries) => {
      for (const { name, src } of entries) {
        const figure = document.createElement("figure"),
          img = document.createElement("img"),
          caption = document.createElement("figcaption");
        img.src = src;
        img.alt = "";
        caption.textContent = name;
        figure.append(img, caption);
        document.querySelector("main").append(figure);
      }
    },
    catalogue.map((c) => ({ ...c, src: new URL(c.src, base).href })),
  );
  await sheet.locator("img").evaluateAll(async (images) => Promise.all(images.map((i) => i.decode())));
  await sheet.screenshot({ path: join(out, "04-tous-les-portraits.png"), fullPage: true });
  await writeFile(join(out, "catalogue.json"), JSON.stringify(catalogue, null, 2));
});
