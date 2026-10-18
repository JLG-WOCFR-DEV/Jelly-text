// Fresh-browser recipe fixtures use the app's validated draft format. Gameplay uses real keys.
import { sceneForUI } from '../src/ui/fixtures.ts';
import { validateScene } from '../src/app/scene.ts';
export const townDocument = () => sceneForUI('town');
export const canvasState = page => page.locator('canvas[data-engine]').evaluate(c => ({...c.dataset}));
let fixtureSequence = 0;
const seededPages = new WeakSet();
export async function loadTownFixture(page, document) {
  document.name = `Recette ville ${++fixtureSequence}`;
  document.text = document.objects.filter(object=>object.char!=='blob').map(object=>object.char).join('');
  document = validateScene(document);
  if(!seededPages.has(page)){
    await page.addInitScript(()=>{const seed=sessionStorage.getItem('jelly-recipe-seed');if(seed)localStorage.setItem('jelly-text-draft-v1',seed);});
    seededPages.add(page);
  }
  await page.evaluate(doc=>sessionStorage.setItem('jelly-recipe-seed',JSON.stringify(doc)),document);
  await page.reload();
  await page.waitForFunction(()=>{const s=document.querySelector('canvas[data-engine]')?.dataset;return s?.floor==='town' && s.p95;},null,{timeout:120000});
  if(document.objects.length===1){
    await page.waitForFunction(position=>{const value=document.querySelector('canvas[data-engine]')?.dataset.mascot;if(!value)return false;const [x,,z]=value.split(',').map(Number);return Math.hypot(x-position[0],z-position[2])<.04;},document.objects[0].position,{timeout:120000});
  }
  await page.waitForFunction(()=>document.querySelector('canvas[data-engine]')?.dataset.p95,null,{timeout:120000});
  await page.keyboard.press('Escape');
  await page.waitForTimeout(1500);
}
export async function focusTownPoint(page, point, wheel=-2400) {
  const doc = townDocument(); doc.name = 'Cadrage de recette'; doc.objects = [doc.objects[0]];
  doc.objects[0].position = [point[0], point[1], point[2]];
  await loadTownFixture(page, doc);
  const resume = page.getByRole('button',{name:'Reprendre',exact:true}); if(await resume.isVisible()) await resume.click();
  await page.getByTestId('tool-explore').click();
  await page.waitForTimeout(1100);
  await page.keyboard.press('Escape');
  await page.mouse.move(640,460); await page.mouse.wheel(0,wheel); await page.waitForTimeout(800);
}
