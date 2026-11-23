import { review, assert, gameBase } from './review-012-helpers.mjs';
import { createDefaultDocument } from '../src/app/scene.ts';
import { encodeShareLink } from '../src/services/share-link.ts';
import { initialVillage } from '#sim/store.ts';
import { readVillageSave } from './village-review-kit.mjs';

await review('game-arrival', async ({ browser, base, report, shot }) => {
  const root = new URL(gameBase(base));
  const local = root.hostname === '127.0.0.1' || root.hostname === 'localhost';
  const newContext = viewport => browser.newContext({ viewport, ignoreHTTPSErrors: local });
  async function newPage(context) {
    const page = await context.newPage();
    page.on('pageerror', error => report.errors.push(String(error)));
    page.setDefaultTimeout(65_000);
    return page;
  }
  const play = page => page.waitForFunction(() => document.querySelector('canvas[data-engine]')?.dataset.tool === 'explore');
  const fresh = await newContext({ width: 320, height: 690 });
  const page = await newPage(fresh);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(root.href, { waitUntil: 'commit' });
  const arrival = page.getByTestId('game-arrival');
  const player = page.getByRole('textbox', { name: 'Ton nom' });
  const island = page.getByRole('textbox', { name: 'Nom de l’île' });
  await arrival.waitFor();
  assert(await page.title() === 'Jelly World' && await island.inputValue() === 'Île Praline', 'the game title and suggested island are visible');
  await page.keyboard.press('Tab');
  assert(await player.evaluate(input => input === document.activeElement), 'the first Tab reaches the player name');
  await page.getByRole('button', { name: 'Entrer dans le village' }).click();
  assert(await player.getAttribute('aria-invalid') === 'true' && await player.evaluate(input => input === document.activeElement), 'an empty name shows an inline error and restores focus');
  await player.fill('Lila');
  await island.fill('Île Sucrée');
  await page.getByLabel('Forme', { exact: true }).selectOption('bunny');
  await page.getByLabel('Parfum', { exact: true }).selectOption('strawberry');
  await page.getByLabel('Nappage', { exact: true }).selectOption('bonbon');
  assert(await arrival.locator('svg[data-shape="bunny"] [data-feature="body"]').getAttribute('fill') === '#ffc2ce', 'shape and flavor update the portrait');
  assert(await arrival.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), 'the form has no horizontal overflow at 320 px');
  await shot(page, '01-arrivee-a-320');
  await island.press('Enter');
  await play(page);
  await page.getByTestId('village-phone').click();
  await page.getByText('Lila · Île Sucrée', { exact: true }).waitFor();
  const saved = (await readVillageSave(page))?.arrival;
  assert(saved?.shape === 'bunny' && saved.coating === 'bonbon' && saved.flavor === 'strawberry', 'the confirmed avatar is saved in IndexedDB');
  await page.keyboard.press('Escape');
  await shot(page, '02-premiere-visite');
  await page.reload({ waitUntil: 'commit' });
  await play(page);
  assert(await arrival.count() === 0, 'a returning player skips arrival');
  await page.getByTestId('village-phone').click();
  await page.getByText('Lila · Île Sucrée', { exact: true }).waitFor();
  await fresh.close();

  const old = await newContext({ width: 1280, height: 860 });
  const oldPage = await newPage(old);
  await oldPage.addInitScript(save => {
    if (!sessionStorage.getItem('old-village-seeded')) {
      localStorage.setItem('jelly-village-v1', save);
      sessionStorage.setItem('old-village-seeded', '1');
    }
  }, JSON.stringify({ ...initialVillage(new Date()), nuggets: 321 }));
  await oldPage.goto(new URL('apps/game/?diagnostics=1', root).href, { waitUntil: 'commit' });
  await oldPage.waitForURL(new URL('?diagnostics=1', root).href);
  await play(oldPage);
  assert(await oldPage.getByTestId('game-arrival').count() === 0 && (await oldPage.getByTestId('village-nuggets').textContent()).includes('321'), 'the old route and an old save keep their progress');
  assert(!await oldPage.getByTestId('village-journey').isVisible(), 'the guided day is reserved for new villages');
  await old.close();

  const studio = await newContext({ width: 1280, height: 860 });
  const studioPage = await newPage(studio);
  const scene = { ...createDefaultDocument(), name: 'Composition d’origine' };
  const link = new URL(await encodeShareLink(scene, root));
  link.searchParams.set('dev', '0');
  const target = new URL('apps/studio/', root);
  target.search = link.search;
  target.hash = link.hash;
  await studioPage.goto(link.href, { waitUntil: 'commit' });
  await studioPage.waitForURL(target.href);
  await studioPage.getByRole('heading', { name: /Composition d’origine/ }).waitFor();
  assert(await studioPage.getByTestId('chrome-toolbar').count() > 0, 'the legacy share opens in the full Studio');
  report.routes = { game: root.pathname, oldGame: oldPage.url(), studio: target.pathname, sharePreserved: true };
  await studio.close();
});
