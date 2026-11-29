import {TOWN,TOWN_SCALE} from "../physics/town-layout.ts";
import {FIRST_FIND} from "#world/journey.ts";
import {sellPrice} from "#sim/economy.ts";
import type {Pickup} from "#sim/items.ts";
import type {VillageState} from "#sim/store.ts";
import {journeyStep} from "#sim/journey.ts";
import type {VillageStore} from "#save/store.ts";
import type {PerspectiveCamera} from "three/webgpu";
import {Vector3} from "three/webgpu";
import {worldBend} from "../graphics/world-bend.ts";

export function firstDayGuide(game:boolean,state:()=>VillageState,store:VillageStore){
  return {
    step:()=>game?journeyStep(state()):undefined,
    flush(before:VillageState["journey"]){if(before?.step!==state().journey?.step)void store.flush();},
    find(pickups:Pickup[],x:number,z:number){
      const finds=pickups.filter(p=>sellPrice(state().day,p.item)>0);
      return finds.find(p=>p.id===FIRST_FIND.id)??finds.sort((a,b)=>Math.hypot(a.x-x,a.z-z)-Math.hypot(b.x-x,b.z-z))[0];
    },
  };
}
export function journeyPin(camera:PerspectiveCamera,canvas:HTMLCanvasElement,point:{x:number;y?:number;z:number}){
    const y=(point.y??TOWN.base.top*TOWN_SCALE)+.035;
    const screen=new Vector3(point.x,y-worldBend.drop(point.z),point.z).applyMatrix4(camera.matrixWorldInverse);
    const behind=screen.z>=0;
    // Project a point behind the camera onto the corresponding viewport edge, without mirroring the direction.
    screen.z=Math.min(-camera.near,behind?-screen.z:screen.z);
    screen.applyMatrix4(camera.projectionMatrix);
    const box=canvas.getBoundingClientRect();
    const x=box.left+(screen.x+1)*box.width/2,sy=box.top+(1-screen.y)*box.height/2;
    const left=box.left+18,right=box.right-18,top=box.top+Math.min(172,box.height*.38),bottom=box.bottom-Math.min(125,box.height*.25);
    const px=Math.max(left,Math.min(right,x)),py=Math.max(top,Math.min(bottom,sy));
    return {x:px,y:py,edge:px!==x||py!==sy,angle:Math.atan2(sy-py,x-px)};
  };
