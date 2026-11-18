// Run with --import before review-village-tabs.mjs, followed by the explicit server URL.
import {chromium} from '../../../scripts/review-012-helpers.mjs';
const villageUrl=new URL(process.argv[2]).href;
const launch=chromium.launch.bind(chromium);
chromium.launch=async opts=>{
 const browser=await launch(opts);
 const makeContext=browser.newContext.bind(browser);
 const close=browser.close.bind(browser),held=new Set();
 browser.close=async (...args)=>{
  for(const release of held)release();
  await close(...args);
 };
 browser.newContext=async (...args)=>{
  const context=await makeContext(...args);
  const makePage=context.newPage.bind(context);
  context.newPage=async (...pageArgs)=>{
   const page=await makePage(...pageArgs);
   page.setDefaultNavigationTimeout(20000);
   return page;
  };
  await context.route('**/__a2_noncritical.png',async route=>{
   console.log('[DEBUG-a2] non-critical resource held');
   let release;
   await new Promise(resolve=>{release=resolve;held.add(resolve);setTimeout(resolve,60000).unref();});
   held.delete(release);
   await route.abort().catch(()=>{});
  });
  await context.route(villageUrl,async route=>{
   const response=await route.fetch();
   const body=(await response.text()).replace('</body>','<img hidden alt="" src="/__a2_noncritical.png"></body>');
   await route.fulfill({response,body});
  });
  await context.addInitScript(()=>{
   const observer=new MutationObserver(()=>{
    if(document.querySelector('#status[hidden]')){
     observer.disconnect();console.debug('[DEBUG-a2] application ready, document '+document.readyState);
    }
   });
   observer.observe(document,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden']});
  });
  context.on('console',message=>{if(message.text().startsWith('[DEBUG-a2]'))console.log(message.text());});
  return context;
 };
 return browser;
};
