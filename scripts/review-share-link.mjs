import { review, fresh, ready, graft, state, assert } from "./review-012-helpers.mjs";
await review("lien-composition", async ({ browser, base, report, shot }) => {
  report.chrome = browser.version();
  const page = await fresh(browser, base, report, { permissions: ["clipboard-read", "clipboard-write"] });
  await graft(page);
  await page.waitForFunction(() => /Devenir une chimère/.test(document.querySelector('[data-testid="undo"]').title));
  await page.getByTestId("open-studio").click();
  const copy = page.getByTestId("copy-share-link");
  await copy.scrollIntoViewIfNeeded();
  await page.bringToFront();
  await copy.click();
  await page.getByTestId("share-link-status").filter({ hasText: "Lien copié." }).waitFor();
  const link = await page.evaluate(() => navigator.clipboard.readText());
  assert(
    link.startsWith(base + "#scene=") && link.length <= 16000,
    "real clipboard contains a bounded composition link",
  );
  report.linkCharacters = link.length;
  await page.getByTestId("share-link-status").scrollIntoViewIfNeeded();
  await shot(page, "01-lien-copie", { characters: link.length, grafts: (await state(page)).grafts });
  const receiver = await browser.newContext({ viewport: { width: 1280, height: 860 } });
  const target = await receiver.newPage();
  target.on("pageerror", (e) => report.errors.push(String(e)));
  await target.goto(link);
  await ready(target);
  const confirm = target.getByTestId("share-link-confirm");
  await confirm.waitFor({ state: "visible" });
  assert(
    (await state(target)).grafts === "0",
    "empty recipient storage keeps the local composition until confirmation",
  );
  assert(
    (await confirm.textContent()).includes("Elle remplacera ta composition actuelle."),
    "replacement is explained",
  );
  for (let i = 0; i < 4; i++) {
    await target.keyboard.press("Tab");
    assert(await confirm.evaluate((n) => n.contains(document.activeElement)), "confirmation traps Tab");
  }
  await shot(target, "02-confirmation");
  await target.getByTestId("share-link-open").click();
  await target.waitForFunction(
    () => document.querySelector("canvas[data-engine]").dataset.grafts === "1" && location.hash === "",
  );
  await shot(target, "03-chimere-recue", {
    grafts: (await state(target)).grafts,
    hash: await target.evaluate(() => location.hash),
  });
  assert(
    (await target.getByTestId("undo").getAttribute("title")).includes("Charger une scène"),
    "the received composition is one undoable loadScene",
  );
  await target.getByTestId("undo").click();
  await target.waitForFunction(() => document.querySelector("canvas[data-engine]").dataset.grafts === "0");
  report.undoGrafts = (await state(target)).grafts;
  await target.waitForTimeout(900);
  // New startup in the same recipient storage, now holding the restored local composition.
  await target.goto("about:blank");
  await target.goto(link);
  await ready(target);
  await confirm.waitFor({ state: "visible" });
  assert((await state(target)).grafts === "0", "the restored local draft is read before choosing the received scene");
  await target.setViewportSize({ width: 390, height: 844 });
  const mobile = await confirm.locator(".share-card").boundingBox();
  assert(mobile.width <= 358 && mobile.x >= 16, "confirmation fits 390 px");
  assert(
    await confirm.locator("button").evaluateAll((nodes) =>
      nodes.every((n) => {
        const b = n.getBoundingClientRect();
        return b.width >= 44 && b.height >= 44;
      }),
    ),
    "confirmation targets measure at least 44 px",
  );
  await shot(target, "04-confirmation-mobile", { width: mobile.width });
  await target.getByTestId("share-link-keep").click();
  assert(await target.evaluate(() => location.hash === ""), "Keep clears the hash");
  assert((await state(target)).grafts === "0", "Keep preserves the recipient draft");
  await shot(target, "04-composition-gardee");
  // Refused clipboard access has a usable selected, readonly fallback.
  await page.bringToFront();
  await page.evaluate(() =>
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: async () => {
          throw new DOMException("Refus", "NotAllowedError");
        },
      },
    }),
  );
  await copy.click();
  const field = page.getByTestId("share-link-fallback");
  await field.waitFor({ state: "visible" });
  const fallback = await field.evaluate((n) => ({
    readonly: n.readOnly,
    selected: n.selectionStart === 0 && n.selectionEnd === n.value.length,
    focused: document.activeElement === n,
    length: n.value.length,
  }));
  const visible = await field.evaluate((n) => {
    const box = n.getBoundingClientRect(),
      panel = n.closest(".shell-panel").getBoundingClientRect();
    return box.top >= panel.top && box.bottom <= panel.bottom - 4;
  });
  assert(
    fallback.readonly && fallback.selected && fallback.focused && fallback.length > 100 && visible,
    "denied clipboard exposes a fully visible, selected readonly link",
  );
  await shot(page, "05-presse-papiers-refuse", fallback);
  const invalid = await receiver.newPage();
  invalid.on("pageerror", (e) => report.errors.push(String(e)));
  await invalid.goto(base + "#scene=broken");
  await ready(invalid);
  const error = invalid.getByTestId("share-link-confirm");
  await error.waitFor({ state: "visible" });
  assert((await error.textContent()).includes("illisible"), "a corrupt hash gives a friendly message");
  assert((await invalid.getByTestId("share-link-open").count()) === 0, "a corrupt hash has no Open action");
  await shot(invalid, "06-lien-corrompu");
  await invalid.getByTestId("share-link-keep").click();
  assert(await invalid.evaluate(() => location.hash === ""), "closing an invalid link removes its hash");
  assert((await state(invalid)).grafts === "0", "corrupt hash did not replace the local composition");
  await receiver.close();
  await page.bringToFront();
});
