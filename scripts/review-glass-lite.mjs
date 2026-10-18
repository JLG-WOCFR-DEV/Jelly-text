import {review,fresh,assert,state} from './review-012-helpers.mjs';
await review('verre-allege',async({browser,base,report,shot})=>{
 const page=await fresh(browser,base,report);
 report.blocked='Le service vidéo ne permet pas de régler le débit ; aucun mode verre allégé livré conformément à l’arrêt prescrit.';
 report.glassLiteImplemented=false;
 await page.getByTestId('settings').click();await page.locator('.panel-nav').getByRole('button',{name:'Décor',exact:true}).click();
 const quality=page.getByTestId('quality');await quality.scrollIntoViewIfNeeded();await quality.selectOption('eco');await page.waitForTimeout(700);
 report.eco=await page.locator('.shell .toolbar').evaluate(n=>{const s=getComputedStyle(n);return {glass:document.documentElement.dataset.glass??null,backdrop:s.backdropFilter,tint:s.backgroundColor};});
 report.eco.canvas=await state(page);assert(await quality.inputValue()==='eco','Eco can still be selected');
 await shot(page,'01-eco-conserve',report.eco);
 await quality.selectOption('auto');await page.waitForTimeout(700);assert(await quality.inputValue()==='auto','Auto is restored');
 report.auto=await page.locator('.shell .toolbar').evaluate(n=>({glass:document.documentElement.dataset.glass??null,backdrop:getComputedStyle(n).backdropFilter}));
 await shot(page,'02-auto-retabli',report.auto);
});
