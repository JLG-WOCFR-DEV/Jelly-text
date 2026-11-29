import type {JellyCue} from "../jelly-sound.ts";
import {TOWN,TOWN_SCALE} from "../physics/town-layout.ts";
import {groundAt,tileOf,townIsland} from "#world/island.ts";

const tones = {
  grass:[98,62,.055], sand:[140,78,.08], wood:[230,145,.065], town:[330,225,.04],
  net:[510,180,.14], shovel:[185,65,.095], water:[650,390,.15], splash:[480,80,.18],
  catch:[350,560,.16], discovery:[360,820,.25], menu:[410,465,.05],
} as const;

export function villageSounds(volume:()=>number,play:(cue:JellyCue)=>boolean) {
  let lastX=NaN,lastZ=NaN,distance=0;
  function sound(kind:keyof typeof tones) {
    const gain=volume()*.32;
    if(gain<=0)return;
    const [from,to,seconds]=tones[kind];
    play({from,to,seconds,gain,wobble:kind==="water"?24:6,wobbleDepth:.07});
  }
  function step(body:{px:number;pz:number}|null) {
    if(!body){lastX=NaN;distance=0;return;}
    const {px:x,pz:z}=body,delta=Math.hypot(x-lastX,z-lastZ);
    lastX=x;lastZ=z;
    if(!Number.isFinite(delta)||delta>.12){distance=0;return;}
    distance+=delta;
    if(distance<.085)return;
    distance%=.085;
    const wood=TOWN.bridges.some(b=>Math.abs(x/TOWN_SCALE-b.x)<TOWN.bridge.hx&&Math.abs(z/TOWN_SCALE-b.z)<TOWN.bridge.hz);
    const island=townIsland(),tile=tileOf(island,x,z);
    const ground=tile&&groundAt(island,tile.i,tile.j);
    if(wood)sound("wood");
    else if(ground==="town"||ground==="grass"||ground==="sand")sound(ground);
  }
  return {sound,step};
}
