import {recipeOutput} from './recipe-output.mjs';
// Real 60 s protocol on a simulated viewport. This is functional QA, never phone performance.
import {createRequire} from 'node:module';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import {join} from 'node:path';
const require=createRequire(import.meta.url);
const {chromium}=require('/Users/legoussejerome/.grok/tools/node_modules/playwright-core');
const base=process.argv[2]??'https://127.0.0.1:5274/';
const out=process.argv[3]??recipeOutput('mobile-measurements');
await mkdir(out,{recursive:true});
const report={base,claim:'Contrôles et protocole sur desktop à 390 × 844, DPR 2 ; aucune mesure de téléphone.',errors:[],requests:[],steps:[]};
const browser=await chromium.launch({channel:'chrome',headless:false});
try{
  const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,hasTouch:true,ignoreHTTPSErrors:true});
  const page=await context.newPage();page.on('pageerror',error=>report.errors.push(String(error)));
  page.on('request',request=>{if(!request.url().startsWith(base)&&!request.url().startsWith('blob:')&&!request.url().startsWith('data:'))report.requests.push(request.url());});
  const state=()=>page.locator('canvas[data-engine]').evaluate(canvas=>({...canvas.dataset}));
  const shot=async name=>{await page.screenshot({path:join(out,name+'.jpg'),type:'jpeg',quality:80});report.steps.push({name,canvas:await state(),status:await page.getByTestId('measurement-status').textContent()});};
  const assert=(ok,message)=>{if(!ok)throw new Error(message);};
  await page.goto(new URL('?decor=salon',base).href);await page.waitForSelector('#status[hidden]',{state:'attached',timeout:90000});
  const help=page.getByTestId('help-dismiss');if(await help.isVisible())await help.click();
  await page.waitForTimeout(2500);
  const pause=page.getByRole('button',{name:'Pause',exact:true});if(await pause.isVisible())await pause.click();
  await page.getByRole('button',{name:'Réglages',exact:true}).click();
  await page.getByRole('button',{name:'Sections des réglages',exact:true}).click();
  await page.getByRole('menuitem',{name:'Mesures',exact:true}).click();
  const initial=await state();
  await shot('01-mesures-pretes');
  const start=page.getByTestId('measurement-start'),cancel=page.getByTestId('measurement-cancel'),download=page.getByTestId('measurement-export');
  assert(!(await start.isDisabled())&&await cancel.isDisabled()&&await download.isDisabled(),'initial controls');
  await page.getByTestId('measurement-quality').selectOption('eco');
  await start.click();await page.waitForFunction(()=>document.querySelector('[data-testid="measurement-status"]')?.textContent?.startsWith('Mesure · 1'),{},{timeout:60000});
  await shot('02-mesure-en-cours');const globalCancel=page.getByTestId('cancel-operation');assert(!(await start.isVisible())&&await start.isDisabled()&&await globalCancel.isVisible()&&!(await globalCancel.isDisabled()),'full canvas with global cancellation');
  report.ecoViewport=await page.getByTestId('measurement-viewport').textContent();const [width,height,dpr]=report.ecoViewport.match(/[\d.]+/g).map(Number);assert(height>400&&Math.abs(dpr-Math.min(2,Math.sqrt(1000000/(width*height))))<.01,'full canvas and actual Eco pixel budget');
  await globalCancel.click();await page.waitForFunction(()=>!document.querySelector('[data-testid="measurement-start"]')?.disabled,{},{timeout:60000});
  const restored=await state();assert(restored.bodyCount===initial.bodyCount&&restored.simulationTime===initial.simulationTime&&restored.paused===initial.paused&&restored.mascot===initial.mascot,'cancel restores the physical checkpoint');
  await shot('03-annulation');
  await page.getByTestId('measurement-quality').selectOption('balanced');
  await start.click();
  for(const count of [1,4,8]){
    await page.waitForFunction(count=>document.querySelector('[data-testid="measurement-status"]')?.textContent?.startsWith(`Mesure · ${count}`),count,{timeout:100000});
    console.log('measuring',count);
  }
  await page.waitForFunction(()=>document.querySelector('[data-testid="measurement-status"]')?.textContent?.startsWith('Mesures terminées'),{},{timeout:100000});
  await shot('04-resultats');
  const downloaded=page.waitForEvent('download');await download.click();const file=await downloaded;const path=join(out,'desktop-viewport-simule.json');await file.saveAs(path);
  const data=JSON.parse(await readFile(path,'utf8'));
  assert(data.format==='jelly-mobile-measurements'&&data.runs.map(r=>r.count).join(',')==='1,4,8','export schema and order');
  assert(data.runs.every(r=>r.measurementMs>=60000&&r.frame.samples>0&&r.frame.p95Ms!==null&&r.qualityChanges.length),'full actual measurement intervals');
  report.protocol={counts:data.runs.map(r=>r.count),durations:data.runs.map(r=>r.measurementMs),samples:data.runs.map(r=>r.frame.samples),viewport:await page.evaluate(()=>({width:innerWidth,height:innerHeight,dpr:devicePixelRatio,secure:isSecureContext}))};
  const final=await state();assert(final.bodyCount===initial.bodyCount&&final.simulationTime===initial.simulationTime&&final.paused===initial.paused&&final.mascot===initial.mascot,'completion restores the physical checkpoint');
  assert(report.errors.length===0&&report.requests.length===0,'no browser error or external request');
  assert(!(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)),'no horizontal page overflow');
}catch(error){report.failure=String(error);throw error;}
finally{await writeFile(join(out,'review.json'),JSON.stringify(report,null,2));await browser.close();}
