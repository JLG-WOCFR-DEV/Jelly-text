import { performance } from 'node:perf_hooks';
import { FIRST_BANK, FIRST_FIND } from '#world/journey.ts';
import { NavGrid } from '#world/navgrid.ts';
import { MUSEUM } from '#sim/museum.ts';
import { createVillageDocument } from '../src/app/scene.ts';
import { TOWN, TOWN_SCALE as K } from '../src/physics/town-layout.ts';
import { assert, gameBase, review, state } from './review-012-helpers.mjs';
import { walkTownTo } from './town-review-kit.mjs';
import { installVillageDate } from './village-date-clock.mjs';
import { readVillageSave, waitForVillageSave } from './village-review-kit.mjs';

const nav = new NavGrid(createVillageDocument());
const counter = id => {
  const b = TOWN.buildings.find(building => building.id === id);
  return { x: (b.x + b.w * .3) * K, z: (b.z + b.d / 2 + .04) * K };
};
const position = async page => {
  const [x,,z] = (await state(page)).mascot.split(',').map(Number);
  return { x, z };
};
const ready = page => page.waitForFunction(() => {
  const canvas = document.querySelector('canvas[data-engine]');
  return canvas?.dataset.tool === 'explore' && canvas.dataset.grounded === '1';
});

async function touchWalk(page, cdp, to) {
  const box = await page.getByTestId('explore-stick').boundingBox();
  assert(box, 'the touch stick is available');
  const r = box.width / 2, x = box.x + r, y = box.y + box.height / 2;
  const send = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  const press = (x, y) => [{ x, y, id: 1 }];
  await send('touchStart', press(x, y));
  try {
    let last, stuck = 0;
    for (let i = 0; i < 125; i++) {
      const p = await position(page), dx = to.x - p.x, dz = to.z - p.z, distance = Math.hypot(dx, dz);
      if (distance < .027) return;
      if (last && Math.hypot(p.x - last.x, p.z - last.z) < .001) stuck++; else stuck = 0;
      if (stuck >= 12) {
        await send('touchEnd', []);
        await page.getByTestId('explore-jump').tap();
        await send('touchStart', press(x, y));
        stuck = 0;
      }
      const tilt = r * Math.max(.38, Math.min(.80, distance * 5));
      await send('touchMove', press(x + tilt * dx / distance, y + tilt * dz / distance));
      last = p;
      await page.waitForTimeout(85);
    }
    throw new Error(`Touch walk stopped at ${JSON.stringify(await position(page))}, heading to ${JSON.stringify(to)}`);
  } finally { await send('touchEnd', []); }
}

await review('game-journey', async ({ browser, base, report, shot }) => {
  report.runs = [];
  for (const touch of [false, true]) {
    const label = touch ? 'tactile' : 'clavier';
    const viewport = touch ? { width: 390, height: 844 } : { width: 1280, height: 860 };
    const url = new URL(gameBase(base));
    const context = await browser.newContext({ viewport, hasTouch: touch, isMobile: touch,
      ignoreHTTPSErrors: ['127.0.0.1', 'localhost'].includes(url.hostname) });
    const page = await context.newPage();
    page.on('pageerror', error => report.errors.push(String(error)));
    page.setDefaultTimeout(15_000);
    const date = touch ? new Date(2026, 6, 12, 14) : new Date(2026, 0, 18, 23);
    if (!touch) await page.emulateMedia({ reducedMotion: 'reduce' });
    await installVillageDate(page, date);
    await page.goto(url.href, { waitUntil: 'commit' });
    const activate = locator => touch ? locator.tap() : locator.press('Enter');
    await page.getByRole('textbox', { name: 'Ton nom' }).fill('Lila');
    const start = performance.now();
    await activate(page.getByRole('button', { name: 'Entrer dans le village' }));
    await ready(page);
    const cdp = touch ? await context.newCDPSession(page) : null;
    const walk = async to => {
      const points = nav.path(nav.nearest(await position(page)), nav.nearest(to));
      for (const p of points) {
        if (cdp) await touchWalk(page, cdp, p);
        else await walkTownTo(page, [p.x / K, p.z / K], { axis: [0, 1], tolerance: .016, maxSteps: 100, hopOverObstacles: true });
      }
    };
    const card = page.getByTestId('village-journey');
    const atStep = step => page.locator(`[data-testid=village-journey][data-step=${step}]`).waitFor();
    const act = async prompt => {
      await page.getByTestId('village-target').filter({ hasText: prompt }).waitFor();
      if (touch) await page.getByTestId('village-action').tap(); else await page.keyboard.press('e');
    };

    await atStep('gather');
    await shot(page, `${label}-premier-objectif`);
    await walk(FIRST_FIND);
    await act('Ramasser');
    await atStep('sell');
    await walk(counter('patisserie'));
    await act('Vendre');
    await activate(page.getByTestId('counter-sell-0'));
    await activate(page.getByRole('button', { name: 'Confirmer la vente' }));
    const sold = await waitForVillageSave(page, s => s.journey?.step === 'rod');
    assert(sold.nuggets > 0 && !sold.pockets.length, 'the shop sold a real pickup');
    if (!touch) {
      await page.reload({ waitUntil: 'commit' });
      await ready(page);
      await atStep('rod');
      await walk(counter('patisserie'));
      await act('Demander la canne');
    }
    await activate(page.getByTestId('journey-rod'));
    await atStep('fish');
    const rod = await waitForVillageSave(page, s => s.journey?.step === 'fish');
    assert(rod.nuggets === sold.nuggets && rod.pockets.length === 1 && rod.pockets[0].item === 'rod' && rod.pockets[0].quantity === 1, 'the gift is one real rod, without a second payout');
    await walk(FIRST_BANK);
    await act('Lancer la ligne');
    if (!touch) {
      await page.getByTestId('village-target').filter({ hasText: 'Le bouchon attend' }).waitFor();
      await page.keyboard.press('e');
    }
    await act('Plouf');
    await activate(page.getByTestId('catch-continue'));
    await atStep('donate');
    const caught = await waitForVillageSave(page, s => s.journey?.step === 'donate');
    const fish = caught.pockets.find(p => p.item !== 'rod')?.item;
    assert(fish, 'the catch is in the pockets');
    await walk(counter(MUSEUM.building));
    await act('Bonbonthèque');
    await activate(page.getByTestId('museum-donate'));
    await activate(page.getByTestId(`museum-give-${fish}`));
    await page.getByRole('heading', { name: 'Premier jour terminé' }).waitFor();
    await shot(page, `${label}-don-termine`);
    await activate(page.getByRole('button', { name: 'Continuer à explorer' }));
    await card.waitFor({ state: 'hidden' });
    const done = await waitForVillageSave(page, s => s.journey?.step === 'done');
    assert(done.museum.donated[fish] && !done.pockets.some(p => p.item === fish), 'Pistache records the real donation');
    const seconds = Math.round((performance.now() - start) / 1000);
    assert(seconds < 600, 'the guided day finishes in under ten minutes');
    if (!touch) {
      await page.reload({ waitUntil: 'commit' });
      await ready(page);
      assert(!await card.isVisible() && (await readVillageSave(page)).journey?.step === 'done', 'completion survives reload');
    }
    report.runs.push({ label, seconds, fish, date: date.toISOString(), reloaded: !touch });
    console.log(`${label} : premier jour terminé en ${seconds} s`);
    await context.close();
  }
});
