import { join } from "node:path";
// C2: the real pocket grid, using the keyboard, a standard pad and touch at 320 px.
import { review, assert, state } from "./review-012-helpers.mjs";
import { freshVillage, moveVillagePlayer, waitForVillageSave } from "./village-review-kit.mjs";
import { createVillageDocument } from "../src/app/scene.ts";
import { initialVillage } from "#sim/store.ts";
import { dailyPickups } from "#sim/items.ts";
import { VILLAGERS } from "#sim/residents.ts";
import { NavGrid } from "#world/navgrid.ts";
import { WATERING_CAN } from "#sim/garden.ts";

await review("village-pockets", async ({ browser, base, out, report, shot }) => {
  const date = new Date("2026-10-22T10:00:00+02:00"),
    doc = createVillageDocument(),
    nav = new NavGrid(doc),
    start = nav.nearest({ x: -2.35, z: 1.71 }),
    save = initialVillage(date);
  doc.objects[0].position = [start.x, 0.22, start.z];
  save.pockets = [
    { item: "rod", quantity: 1 },
    { item: "net", quantity: 1 },
    { item: "shovel", quantity: 1 },
    { item: WATERING_CAN, quantity: 1 },
    { item: "berlingot", quantity: 2 },
    { item: "lamp", quantity: 1 },
    { item: "sugar", quantity: 3 },
  ];
  save.tools = { version: 2, wear: { rod: 29 }, broken: {}, held: null };
  save.collected = dailyPickups(save.day, doc).map((p) => p.id);
  const game = new URL("apps/game/", base).href,
    page = await freshVillage(browser, game, report, { doc, date, save, viewport: { width: 1440, height: 900 } });
  await page.waitForFunction(() => document.querySelector("canvas[data-engine]").dataset.grounded === "1");
  const slot = (n) => page.getByTestId(`pocket-slot-${n}`),
    focused = async (n) =>
      assert(await slot(n).evaluate((e) => document.activeElement === e), `case ${n + 1} has keyboard focus`);
  await page.keyboard.press("i");
  await focused(0);
  assert(
    (await page.getByRole("grid", { name: "Les vingt cases de tes poches" }).count()) === 1,
    "the grid has its accessible name",
  );
  assert(
    (await page.getByRole("gridcell").count()) === 20 && (await page.getByRole("row").count()) === 4,
    "twenty cells in four rows",
  );
  await page.getByRole("button", { name: /Canne.*quantité 1.*1 utilisation restante sur 30.*case 1 sur 20/ }).waitFor();
  assert(
    (await page.getByTestId("pocket-durability").getAttribute("value")) === "1",
    "the selected rod shows its last use",
  );
  await page.evaluate(() => {
    window.__pocketFocus = [];
    document.addEventListener("focusin", (e) => {
      if (e.target.dataset.slot) window.__pocketFocus.push(e.target.dataset.slot);
    });
  });
  await page.keyboard.press("ArrowRight");
  await focused(1);
  assert(
    JSON.stringify(await page.evaluate(() => window.__pocketFocus)) === '["1"]',
    "an arrow focuses only its destination cell",
  );
  await page.keyboard.press("ArrowDown");
  await focused(6);
  await page.keyboard.press("Home");
  await focused(0);
  await page.keyboard.press("End");
  await focused(19);
  assert((await slot(19).getAttribute("aria-label")).includes("Case vide"), "an empty case is announced");
  await page.keyboard.press("Enter");
  await focused(19);
  await page.keyboard.press("Home");
  await page.keyboard.press("Enter");
  assert(
    await page.getByTestId("pocket-hold").evaluate((e) => document.activeElement === e),
    "Enter reaches the selected object’s actions",
  );
  await page.keyboard.press("Space");
  await page.getByTestId("village-panel").waitFor({ state: "hidden" });
  await page.waitForTimeout(200);
  assert((await state(page)).grounded === "1", "Space activates the tool action without jumping on return to play");
  await waitForVillageSave(page, (s) => s.tools.held === "rod");
  await page.keyboard.press("i");
  assert((await slot(0).getAttribute("aria-label")).includes("en main"), "the held tool is announced in its cell");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await waitForVillageSave(page, (s) => s.tools.held === null);
  await page.keyboard.press("i");
  await page.keyboard.press("Home");
  for (let i = 0; i < 4; i++) await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Space");
  await waitForVillageSave(page, (s) => s.pockets.find((p) => p.item === "berlingot")?.quantity === 1);
  await page.keyboard.press("Escape");
  await page.getByTestId("village-target").filter({ hasText: "Ramasser" }).waitFor();
  await page.keyboard.press("e");
  await waitForVillageSave(page, (s) => s.pockets.find((p) => p.item === "berlingot")?.quantity === 2);
  await page.keyboard.press("i");
  await slot(5).click();
  await page.getByTestId("village-install-lamp").click();
  await page.getByRole("dialog", { name: "Aménager", exact: true }).waitFor();
  await page.getByRole("button", { name: "Poser ici", exact: true }).click();
  await page.getByTestId("village-panel").waitFor({ state: "hidden" });
  await waitForVillageSave(page, (s) => s.world.furniture.some((p) => p.item === "lamp"));
  await page.keyboard.press("i");
  await page.keyboard.press("Home");
  const tabbables = await page
    .getByTestId("village-panel")
    .locator('button:not(:disabled):not([tabindex="-1"])')
    .count();
  for (let n = 0; n < tabbables + 1; n++) {
    await page.keyboard.press("Tab");
    assert(
      await page.getByTestId("village-panel").evaluate((e) => e.contains(document.activeElement)),
      "Tab stays in the pockets",
    );
  }
  await shot(page, "01-grille-au-clavier");
  await page.screenshot({ path: join(out, "desktop.png"), fullPage: true });
  await page.keyboard.press("Escape");

  // The runtime still reads and dispatches the standard controller's real A/B/X edges.
  await page.evaluate(() => {
    window.__pocketPad = { axes: [0, 0, 0, 0], buttons: Array(16).fill(false) };
    navigator.getGamepads = () => [
      {
        id: "recette-poches",
        index: 0,
        connected: true,
        mapping: "standard",
        timestamp: performance.now(),
        axes: window.__pocketPad.axes,
        buttons: window.__pocketPad.buttons.map((p) => ({ pressed: p, touched: p, value: p ? 1 : 0 })),
      },
    ];
  });
  const press = async (n) => {
    await page.evaluate((n) => {
      window.__pocketPad.buttons[n] = true;
    }, n);
    await page.waitForTimeout(200);
    await page.evaluate((n) => {
      window.__pocketPad.buttons[n] = false;
    }, n);
    await page.waitForTimeout(250);
  };
  await press(2);
  await page.keyboard.press("Home");
  await page.waitForTimeout(250);
  await press(15);
  await focused(1);
  await press(0);
  await press(0);
  await waitForVillageSave(page, (s) => s.tools.held === "net");
  await press(2);
  const before = (await state(page)).mascot.split(",").map(Number);
  await page.evaluate(() => {
    window.__pocketPad.axes = [1, 0, 0, 0];
  });
  await page.waitForTimeout(600);
  await page.evaluate(() => {
    window.__pocketPad.axes = [0, 0, 0, 0];
  });
  const after = (await state(page)).mascot.split(",").map(Number);
  assert(
    Math.hypot(after[0] - before[0], after[2] - before[2]) < 0.008,
    "the left stick navigates the grid without walking",
  );
  await shot(page, "02-grille-a-la-manette");
  await press(1);
  assert(await page.getByTestId("village-panel").isHidden(), "B closes the pockets");
  await page.close();

  const phone = await freshVillage(browser, game, report, {
    doc,
    date,
    save,
    viewport: { width: 320, height: 740 },
    touch: true,
  });
  await phone.getByTestId("village-pockets").tap();
  const boxes = await phone.locator(".pocket-slot").evaluateAll((es) =>
    es.map((e) => {
      const r = e.getBoundingClientRect();
      return { x: r.x, y: r.y, width: r.width, height: r.height, label: e.getAttribute("aria-label") };
    }),
  );
  assert(
    boxes.length === 20 && boxes.every((b) => b.width >= 44 && b.height >= 44),
    "all twenty touch targets are at least 44 px",
  );
  assert(
    new Set(boxes.slice(0, 5).map((b) => Math.round(b.y))).size === 1 && boxes[5].y > boxes[0].y,
    "five columns at 320 px",
  );
  assert(
    (await phone.evaluate(() => document.documentElement.scrollWidth <= innerWidth)) &&
      (await phone.getByTestId("village-panel").evaluate((e) => e.scrollWidth <= e.clientWidth)),
    "the page and pockets do not overflow horizontally",
  );
  await phone.getByTestId("pocket-slot-4").tap();
  await phone.getByTestId("village-drop-4").tap();
  await waitForVillageSave(phone, (s) => s.pockets.find((p) => p.item === "berlingot")?.quantity === 1);
  await shot(phone, "03-poches-au-doigt-320");
  await phone.screenshot({ path: join(out, "user-320.png"), fullPage: true });
  await phone.setViewportSize({ width: 390, height: 844 });
  await phone.screenshot({ path: join(out, "mobile.png"), fullPage: true });
  report.phone = { boxes };
  await phone.getByTestId("village-close").tap();
  await phone.close();

  // Offering is a real nearby-resident action; the saved recipient and quantity are checked.
  const gift = await freshVillage(browser, base, report, { doc: createVillageDocument(), date, save });
  await gift.getByTestId("tool-explore").click();
  let recipient;
  for (let attempt = 0; attempt < 8 && !recipient; attempt++) {
    const residents = JSON.parse((await state(gift)).villagers),
      r = residents.find((r) => r.id === "guimauve") ?? residents[0];
    const spot = [
      [0, 0.075],
      [0.075, 0],
      [-0.075, 0],
      [0, -0.075],
    ]
      .map(([x, z]) => ({ x: r.x + x, z: r.z + z }))
      .find((p) => nav.safe(p));
    if (!spot) continue;
    await moveVillagePlayer(gift, spot.x, spot.z);
    await gift.keyboard.press("i");
    await gift.getByTestId("pocket-slot-4").click();
    const offer = gift.getByTestId("village-offer-4");
    if (await offer.isEnabled()) {
      const label = await offer.textContent();
      recipient = VILLAGERS.find((v) => `Offrir à ${v.name}` === label);
      await offer.click();
    } else await gift.keyboard.press("Escape");
  }
  assert(recipient, "a nearby resident can receive the selected object");
  const offered = await waitForVillageSave(gift, (s) => s.pockets.find((p) => p.item === "berlingot")?.quantity === 1);
  assert(offered.friendship[recipient.id] > save.friendship[recipient.id], "offering befriends the named recipient");
  await shot(gift, "04-objet-offert");
  report.recipient = recipient.id;
  await gift.close();
});
