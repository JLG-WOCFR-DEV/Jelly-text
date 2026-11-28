import {recipeOutput} from './recipe-output.mjs';
import {checkGpu,requireFreeGpu} from './review-gpu.mjs';
import {captureFailureState} from './review-failure.mjs';
import {createRequire} from 'node:module';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
const require=createRequire(import.meta.url);
export const {chromium}=require('playwright-core');
export const assert=(ok,message)=>{if(!ok)throw new Error(message);};
export function projectRoot(base){
 const url=new URL(base);
 return /\/apps\/(?:studio|game)\/(?:index\.html)?$/.test(url.pathname)?new URL('../../',url):new URL('./',url);
}
export function studioBase(base){
 const url=new URL(base);
 if(/\/apps\/(?:studio|game)\/(?:index\.html)?$/.test(url.pathname)||!url.pathname.endsWith('/'))return url;
 const studio=new URL('apps/studio/',url);
 studio.search=url.search;studio.hash=url.hash;
 return studio;
}
export const gameBase=base=>projectRoot(base).href;
/** True on Vite's dev server; a build has no `/src` modules and none of the DEV-only test hooks. */
export const onDevServer=async page=>{
 const dev=await page.evaluate(()=>!!document.querySelector('script[src$="/@vite/client"]'));
 // JELLY_RECIPE_SERVER says which one the run targets: a detection that disagrees fails instead of skipping checks.
 const expected=process.env.JELLY_RECIPE_SERVER;if(expected&&(expected==='dev')!==dev)throw new Error(`serveur ${dev?'de dev':'de build'} détecté, ${expected} attendu`);
 return dev;
};
export async function review(subject,run){
 const base=studioBase(process.argv[2]??'http://127.0.0.1:5282/').href,out=process.argv[3]??recipeOutput(subject);
 await mkdir(out,{recursive:true});let browser;
 const report={base,errors:[],renderErrors:[],steps:[]};const start=Date.now();
 const shot=async(page,name,extra={})=>{await page.screenshot({path:join(out,name+'.jpg'),type:'jpeg',quality:84});report.steps.push({name,...extra});console.log(name,JSON.stringify(extra));};
 try{report.gpu=subject==='village-performance'?requireFreeGpu():checkGpu();
  // On an HTTPS build: another installed browser, and the one local certificate Chrome may accept (its SPKI hash).
  const channel=process.env.JELLY_QUAL_CHANNEL??'chrome',spki=process.env.JELLY_QUAL_SPKI;
  report.browser=channel;
  console.log('Machine avant recette :',JSON.stringify(report.gpu));browser=await chromium.launch({channel,headless:false,args:spki?[`--ignore-certificate-errors-spki-list=${spki}`]:[]});
  // Listen before the first page is created, including popups and later share contexts.
  browser.on('context',context=>context.on('console',message=>{
   if(message.type()!=='error'||!/shader|WebGPU|validation/i.test(message.text()))return;
   report.renderErrors.push({text:message.text(),page:message.page()?.url(),location:message.location()});
   report.errors.push('[console] '+message.text());
  }));
  await run({browser,base,out,report,shot});
  assert(!report.errors.length,'no JavaScript or rendering errors');}
 catch(e){report.failure=String(e);if(e.loading){report.loading=e.loading;try{await e.loadingPage.screenshot({path:join(out,'loading-timeout.jpg'),type:'jpeg',quality:84,timeout:5000});report.loading.screenshot='loading-timeout.jpg';}catch(shotError){report.loading.screenshotError=String(shotError);}}
  else if(browser){try{report.failureState=await captureFailureState(browser,out);}catch(error){report.failureState={diagnosticError:String(error)};}}
  if(e.gpu)report.gpu=e.gpu;if(e.exitCode){process.exitCode=e.exitCode;console.error(e.message);}else throw e;}
 finally{report.elapsedSeconds=(Date.now()-start)/1000;await writeFile(join(out,'review.json'),JSON.stringify(report,null,2));await browser?.close();}
}
export const state=page=>page.locator('canvas[data-engine]').evaluate(c=>({...c.dataset}));
export async function ready(page){
 try{await page.bringToFront();await page.waitForSelector('#status[hidden]',{state:'attached',timeout:90000});}
 catch(error){
  let timer;
  try{error.loading=await Promise.race([
   page.evaluate(()=>({url:location.href,readyState:document.readyState,visibility:document.visibilityState,status:document.querySelector('#status')?.textContent,hidden:document.querySelector('#status')?.hidden,engine:document.querySelector('canvas[data-engine]')?.dataset.engine})),
   new Promise(resolve=>{timer=setTimeout(()=>resolve({snapshotError:'Page non réactive après 2 s'}),2000);}),
  ]);}catch(snapshotError){error.loading={snapshotError:String(snapshotError)};}finally{clearTimeout(timer);}
  try{error.loading.gpu=checkGpu();}catch(gpuError){error.loading.gpuError=String(gpuError);}
  error.loadingPage=page;throw error;
 }
 await page.waitForTimeout(1200);
 const dismiss=page.getByTestId('help-dismiss');if(await dismiss.isVisible())await dismiss.click();
 const resume=page.getByRole('button',{name:'Reprendre',exact:true});if(await resume.isVisible())await resume.click();
}
export async function fresh(browser,base,report,options={}){
 const page=await browser.newPage({viewport:{width:1280,height:860},...options});page.setDefaultTimeout(90000);page.on('pageerror',e=>report.errors.push(String(e)));
 await page.goto(new URL('?decor=salon',base).href);await page.evaluate(()=>localStorage.clear());await page.reload();await ready(page);return page;
}
export const hold=async(page,key,ms)=>{await page.keyboard.down(key);await page.waitForTimeout(ms);await page.keyboard.up(key);};
export async function graft(page){
 await page.getByTestId('open-studio').click();await page.getByTestId('object-list').getByRole('button',{name:/^Lettre J/}).click();
 await page.getByTestId('position-x').fill('1.2');await page.getByTestId('position-z').fill('0');await page.getByTestId('apply-position').click();
 await page.keyboard.press('Escape');const resume=page.getByRole('button',{name:'Reprendre',exact:true});if(await resume.isVisible())await resume.click();
 await page.waitForFunction(()=>Number(document.querySelector('canvas[data-engine]').dataset.grafts)===1,{},{timeout:20000});
 await page.waitForTimeout(1000);
}
