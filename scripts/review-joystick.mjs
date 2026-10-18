import {review,fresh,assert,state} from './review-012-helpers.mjs';
await review('joystick',async({browser,base,report,shot})=>{
 const page=await fresh(browser,base,report,{viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:2});
 await page.getByTestId('tool-explore').click();await page.waitForFunction(()=>document.querySelector('canvas[data-engine]').dataset.tool==='explore');
 report.blocked='Le périmètre ne permet pas de raccorder le stick au runtime ni de vibrer au contact d’un meuble. Croix existante conservée.';
 report.implementedJoystick=false;
 await shot(page,'01-commandes-conservees',{mascot:(await state(page)).mascot});
 const button=page.getByTestId('explore-left'),box=await button.boundingBox();assert(box&&box.width>=44&&box.height>=44,'existing touch directions remain usable');
 const cdp=await page.context().newCDPSession(page),x=box.x+box.width/2,y=box.y+box.height/2;
 const before=(await state(page)).mascot.split(',').map(Number);
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y,id:1}]});await page.waitForTimeout(1500);
 await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await page.waitForTimeout(600);
 const after=(await state(page)).mascot.split(',').map(Number);report.displacement=Math.hypot(after[0]-before[0],after[2]-before[2]);
 assert(report.displacement>.05,'existing touch input still moves the mascot');
 await shot(page,'02-apres-marche',{mascot:(await state(page)).mascot,displacement:report.displacement});
 report.analogBrowserRatio=null;report.analogBrowserRatioReason='Aucun stick monté : le critère ×1,7 ne peut pas être mesuré dans le périmètre autorisé.';
});
