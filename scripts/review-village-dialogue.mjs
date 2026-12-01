import { join } from "node:path";
import { review, assert, state } from "./review-012-helpers.mjs";
import { freshVillage, moveVillagePlayer, readVillageSave, waitForVillageSave } from "./village-review-kit.mjs";
import { createVillageDocument } from "../src/app/scene.ts";
import { initialVillage } from "#sim/store.ts";
import { syllables } from "../src/jelly-sound.ts";
import { dailyPickups } from "#sim/items.ts";
import { outsideResidents } from "#sim/schedule.ts";
import { NavGrid } from "#world/navgrid.ts";
import { walkTownTo } from "./town-review-kit.mjs";
import { TOWN_SCALE as K } from "../src/physics/town-layout.ts";
import { setVillageDate } from "./village-date-clock.mjs";
await review("village-dialogue", async ({ browser, base, out, report, shot }) => {
  const doc = createVillageDocument(),
    nav = new NavGrid(doc);
  let day;
  for (let n = 0; n < 365; n++) {
    const t = new Date(Date.UTC(2026, 9, 1 + n)),
      d = t.toISOString().slice(0, 10),
      ids = outsideResidents(d, 10, false);
    if (
      ids.includes("guimauve") &&
      ids.includes("reglisse") &&
      dailyPickups(d, doc).filter((p) => p.item === "berlingot").length >= 3
    ) {
      day = d;
      break;
    }
  }
  assert(day, "day with both request residents");
  const date = new Date(`${day}T10:00:00`),
    g = doc.objects.find((o) => o.villager === "guimauve");
  doc.objects[0].position = [g.position[0], 0.22, g.position[2] + 0.08];
  let page = await freshVillage(browser, base, report, { doc, date, viewport: { width: 1440, height: 900 } });
  await page.getByTestId("tool-explore").click();
  // Plan 020, C5: the speaker babbles its line. `babble` is `villager:syllables asked so far:pitch of the last one:
  // syllables the synthesiser really sounded` (it refuses a sound begun less than 35 ms after another); the
  // oscillators the page really starts are counted too (three per sound of the synthesiser, whatever the sound).
  const babble = async () => {
    const [who, count, pitch, sounded] = ((await state(page)).babble ?? ":::").split(":");
    return { who, count: Number(count) || 0, pitch: Number(pitch) || 0, sounded: Number(sounded) || 0 };
  };
  const countOscillators = () =>
    page.evaluate(() => {
      window.__oscillators = 0;
      const make = AudioContext.prototype.createOscillator;
      AudioContext.prototype.createOscillator = function () {
        window.__oscillators++;
        return make.call(this);
      };
    });
  await countOscillators();
  report.voice = {};
  const finishLine = async () => {
    const line = page.getByTestId("conversation-line");
    await line.waitFor();
    if ((await line.getAttribute("data-writing")) === "true") await page.keyboard.press("Enter");
    await page.waitForFunction(
      () => document.querySelector("[data-testid=conversation-line]")?.dataset.writing === "false",
    );
  };
  // A resident keeps walking while the player is being placed, at the world's own pace whatever the machine's (plan 020,
  // A6): the pose is read again and the approach retried until the two are close enough to talk.
  async function approach(id) {
    const prompt = page
      .getByTestId("village-target")
      .filter({ hasText: `Parler · ${id === "reglisse" ? "Réglisse" : "Guimauve"}` });
    report.approaches ??= {};
    const game = !(await page.getByTestId("open-studio").count());
    for (let attempt = 1; attempt <= 8; attempt++) {
      if (await prompt.isVisible()) {
        await page.keyboard.press("e");
        return;
      }
      const pose = JSON.parse((await state(page)).villagers).find((v) => v.id === id);
      assert(pose, `${id} is outside`);
      // Beside the resident, on a cell the player can stand on: a spot inside a wall or a bank would be moved by the editor.
      const spot = [
        [0, 0.075],
        [0.075, 0],
        [-0.075, 0],
        [0, -0.075],
      ]
        .map(([dx, dz]) => ({ x: pose.x + dx, z: pose.z + dz }))
        .find((p) => nav.safe(p));
      report.approaches[id] = attempt;
      if (!spot) {
        await page.waitForTimeout(1500);
        continue;
      }
      if (game) {
        const [x, , z] = (await state(page)).mascot.split(",").map(Number),
          path = nav.path({ x, z }, spot);
        assert(path.length, "a real walking path reaches the resident");
        for (const p of path) {
          if (await prompt.isVisible()) break;
          await walkTownTo(page, [p.x / K, p.z / K], {
            axis: [0, 1],
            tolerance: 0.015,
            maxSteps: 160,
            stopWhen: () => prompt.isVisible(),
          });
        }
      } else await moveVillagePlayer(page, spot.x, spot.z);
      if (
        await prompt.waitFor({ timeout: 3000 }).then(
          () => true,
          () => false,
        )
      ) {
        await page.keyboard.press("e");
        return;
      }
    }
    assert(false, `${id} could not be approached in eight tries`);
  }
  await approach("guimauve");
  const line = page.getByTestId("conversation-line");
  await line.waitFor();
  const partial = await line.locator(".conversation-writing").textContent(),
    full = await line.locator(".conversation-readable").textContent();
  assert(
    (await line.getAttribute("data-writing")) === "true" && partial.length < full.length,
    "the visible sentence is being written while its accessible text is already complete",
  );
  report.typing = { partial, full, accessibility: await page.getByTestId("village-panel").ariaSnapshot() };
  await page.waitForFunction(() =>
    (document.querySelector("canvas[data-engine]").dataset.babble ?? "").startsWith("guimauve:"),
  );
  await shot(page, "01-texte-en-cours");
  await page.keyboard.press("e");
  assert((await line.getAttribute("data-writing")) === "false", "E completes the sentence");
  const cut = await babble(),
    inLine = syllables(full).length;
  await page.waitForTimeout(600);
  const after = await babble();
  report.voice.guimauve = {
    ...after,
    syllablesInLine: inLine,
    oscillators: await page.evaluate(() => window.__oscillators),
  };
  assert(
    cut.who === "guimauve" && cut.count >= 1 && cut.count < inLine,
    `Guimauve babbled the syllables written so far, not the whole line (${cut.count} of ${inLine})`,
  );
  assert(after.count === cut.count, "once the sentence is shown at once, the babble stops");
  assert(
    report.voice.guimauve.oscillators >= 3,
    `the page really started sound oscillators (${report.voice.guimauve.oscillators})`,
  );
  let saved = await readVillageSave(page);
  assert(saved.friendship.guimauve === 0, "fast passage did not choose Discuter");
  await page.keyboard.press("ArrowRight");
  assert(
    await page.getByRole("button", { name: "Offrir…", exact: true }).evaluate((e) => document.activeElement === e),
    "Right selects the next reply",
  );
  await page.keyboard.press("ArrowLeft");
  assert(
    await page.getByRole("button", { name: "Discuter", exact: true }).evaluate((e) => document.activeElement === e),
    "Left returns to the first reply",
  );
  await page.keyboard.press("Enter");
  await page.waitForFunction(
    () => document.querySelector("[data-testid=conversation-line]")?.dataset.writing === "true",
  );
  const said = await page.getByTestId("conversation-line").locator(".conversation-readable").textContent();
  await page.evaluate(() => {
    window.__dialoguePad = { buttons: Array(16).fill(false) };
    navigator.getGamepads = () => [
      {
        id: "recette-dialogue",
        index: 0,
        connected: true,
        mapping: "standard",
        timestamp: performance.now(),
        axes: [0, 0, 0, 0],
        buttons: window.__dialoguePad.buttons.map((p) => ({ pressed: p, touched: p, value: p ? 1 : 0 })),
      },
    ];
    window.__dialoguePad.buttons[0] = true;
  });
  await page.waitForTimeout(200);
  await page.evaluate(() => {
    window.__dialoguePad.buttons[0] = false;
  });
  await page.waitForTimeout(200);
  assert(
    (await page.getByTestId("conversation-line").getAttribute("data-writing")) === "false",
    "A also completes the sentence",
  );
  saved = await waitForVillageSave(page, (s) => s.friendship.guimauve === 1);
  assert(
    (await page.getByTestId("conversation-line").locator(".conversation-readable").textContent()) === said &&
      saved.friendship.guimauve === 1,
    "the same A press never chooses another reply",
  );
  assert((await page.getByTestId("village-panel").textContent()).includes("♥"), "friendship heart visible");
  await shot(page, "02-guimauve");
  await page.screenshot({ path: join(out, "desktop-editor.png"), fullPage: true });
  await page.keyboard.press("Escape");
  const beforeReglisse = (await babble()).count;
  await approach("reglisse");
  // Left to write itself, the line is babbled to its last syllable, in a voice much lower than Guimauve's.
  {
    const l = page.getByTestId("conversation-line");
    await l.waitFor();
    const text = await l.locator(".conversation-readable").textContent(),
      from = beforeReglisse;
    await page.waitForFunction(
      () => document.querySelector("[data-testid=conversation-line]")?.dataset.writing === "false",
    );
    const done = await babble();
    report.voice.reglisse = { ...done, syllablesInLine: syllables(text).length, babbled: done.count - from };
    assert(
      done.who === "reglisse" && done.count - from === syllables(text).length,
      `every syllable of Réglisse's line was asked of the synthesiser (${done.count - from} of ${syllables(text).length})`,
    );
    assert(
      done.sounded >= done.count - 3 && done.sounded <= done.count,
      `and nearly all really sounded (${done.sounded} of ${done.count} since the page opened)`,
    );
    assert(
      done.pitch > 0 && done.pitch < report.voice.guimauve.pitch * 0.75,
      `the grump speaks lower than the sweet one (${done.pitch} Hz, ${report.voice.guimauve.pitch} Hz)`,
    );
  }
  await finishLine();
  await page.getByRole("button", { name: /Accepter : 3 berlingot/i }).click();
  await finishLine();
  await shot(page, "03-demande");
  await page.keyboard.press("Escape");
  for (const p of dailyPickups(day, doc)
    .filter((p) => p.item === "berlingot")
    .slice(0, 3)) {
    await moveVillagePlayer(page, p.x, p.z);
    await page.getByTestId("village-target").filter({ hasText: "Ramasser" }).waitFor();
    await page.keyboard.press("e");
  }
  await approach("reglisse");
  await finishLine();
  await page.getByRole("button", { name: "Offrir…", exact: true }).click();
  assert(
    !(await page.getByTestId("village-panel").getAttribute("class")).includes("village-conversation"),
    "the object chooser keeps its panel",
  );
  await page.getByRole("button", { name: /^Berlingot · 3$/ }).click();
  await finishLine();
  await shot(page, "04-recompense");
  assert((await page.getByTestId("village-nuggets").textContent()).includes("60"), "request grants sixty nuggets");
  await page.keyboard.press("Escape");
  const tomorrow = new Date(date);
  tomorrow.setDate(tomorrow.getDate() + 1);
  await setVillageDate(page, tomorrow);
  await page.waitForTimeout(500);
  await page.getByTestId("village-mail").click();
  await page.getByRole("dialog", { name: "Courrier du village" }).waitFor();
  assert(
    !(await page.getByTestId("village-panel").getAttribute("class")).includes("village-conversation"),
    "the letter keeps its panel",
  );
  await shot(page, "05-lettre-du-lendemain");
  await page.waitForTimeout(400);
  const save = await readVillageSave(page);
  assert(save.mail.length === 2 && save.recipes.includes("lamp"), "letter and rewarded recipe persist");
  report.day = day;
  await page.close();
  // The game page walks to the neighbour without the editor, then keeps the same dialogue while resizing.
  page = await freshVillage(browser, new URL("apps/game/", base).href, report, {
    doc,
    date,
    viewport: { width: 1440, height: 900 },
    touch: true,
  });
  await approach("guimauve");
  await finishLine();
  await shot(page, "06-bulle-en-jeu");
  await page.screenshot({ path: join(out, "desktop.png"), fullPage: true });
  await page.getByRole("button", { name: "Discuter", exact: true }).click();
  await page.waitForFunction(
    () => document.querySelector("[data-testid=conversation-line]")?.dataset.writing === "true",
  );
  await page.setViewportSize({ width: 320, height: 740 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.waitForFunction(
    () => document.querySelector("[data-testid=conversation-line]")?.dataset.writing === "false",
  );
  const calm = page.getByTestId("conversation-line");
  await calm.waitFor();
  assert(
    (await calm.getAttribute("data-writing")) === "false",
    "reduced motion shows the complete sentence immediately",
  );
  {
    const before = await babble();
    await page.waitForTimeout(500);
    assert((await babble()).count === before.count, "reduced motion: the sentence shows at once, and nobody babbles");
  }
  assert(
    (await calm.locator(".conversation-writing").textContent()) ===
      (await calm.locator(".conversation-readable").textContent()),
    "the whole visible sentence matches the accessible text",
  );
  assert(await page.getByTestId("conversation-skip").isHidden(), "reduced motion needs no fast-passage control");
  await page.keyboard.press("Shift+Tab");
  assert(
    await page.getByRole("button", { name: "Au revoir", exact: true }).evaluate((e) => document.activeElement === e),
    "Shift+Tab from the dialogue text reaches the last reply",
  );
  await page.keyboard.press("Tab");
  assert(await page.getByTestId("village-close").evaluate((e) => document.activeElement === e), "Tab wraps to Close");
  await page.keyboard.press("Tab");
  await page.getByRole("button", { name: "Discuter", exact: true }).tap();
  await page.waitForTimeout(200);
  assert(
    (await page.getByTestId("conversation-line").getAttribute("data-writing")) === "false",
    "the next sentence is immediate too",
  );
  const panel = page.getByTestId("village-panel");
  await page.waitForTimeout(300);
  report.phone = await panel.evaluate((e) => {
    const r = e.getBoundingClientRect();
    return {
      left: r.left,
      right: r.right,
      top: r.top,
      bottom: r.bottom,
      width: r.width,
      height: r.height,
      tail: parseFloat(e.style.getPropertyValue("--conversation-tail")),
      overflow: e.scrollWidth > e.clientWidth,
    };
  });
  assert(
    report.phone.left >= 11 &&
      report.phone.right <= 309 &&
      report.phone.top >= 11 &&
      report.phone.bottom <= 729 &&
      !report.phone.overflow,
    "the anchored bubble fits the 320 px viewport",
  );
  const replies = await page.locator(".conversation-choices button:not([hidden])").evaluateAll((nodes) =>
    nodes.map((e) => {
      const r = e.getBoundingClientRect(),
        p = e.parentElement.getBoundingClientRect();
      return r.top >= p.top - 1 && r.bottom <= p.bottom + 1;
    }),
  );
  assert(replies.length === 4 && replies.every(Boolean), "all four replies fit without scrolling at 320 px");
  assert(
    report.phone.tail >= 20 && report.phone.tail <= report.phone.width - 20,
    "the tail stays within the bubble after clamping",
  );
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("End");
  assert(
    await page.getByRole("button", { name: "Au revoir", exact: true }).evaluate((e) => document.activeElement === e),
    "End focuses the last reply",
  );
  await shot(page, "07-bulle-320-mouvement-reduit");
  await page.screenshot({ path: join(out, "user-320.png"), fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(300);
  await page.screenshot({ path: join(out, "mobile.png"), fullPage: true });
  await page.getByRole("button", { name: "Au revoir", exact: true }).tap();
  assert(await panel.isHidden(), "the touch reply closes the conversation");
  await page.close();
  // A village whose ambience is at zero says nothing: the line writes itself to the end in silence.
  await page.close();
  const hushed = initialVillage(date);
  hushed.ambience = 0;
  page = await freshVillage(browser, base, report, { doc, date, save: hushed, viewport: { width: 1440, height: 900 } });
  await page.getByTestId("tool-explore").click();
  await countOscillators();
  await approach("guimauve");
  await page.waitForFunction(
    () => document.querySelector("[data-testid=conversation-line]")?.dataset.writing === "false",
  );
  await page.waitForTimeout(300);
  report.voice.muted = {
    babble: (await state(page)).babble ?? null,
    oscillators: await page.evaluate(() => window.__oscillators),
  };
  assert(report.voice.muted.babble === null, `with the ambience at zero nobody babbles (${report.voice.muted.babble})`);
  await shot(page, "08-village-muet");
});
