import {HerbariumPlacement} from "./herbarium-placement.ts";
import type {HerbariumPlacementRequest,HerbariumPlacementReply} from "./herbarium-placement-client.ts";

const scope=self as unknown as {
  onmessage:(event:MessageEvent<HerbariumPlacementRequest>)=>void;
  postMessage:(reply:HerbariumPlacementReply)=>void;
};
const planner=new HerbariumPlacement();
scope.onmessage=({data})=>{
  try{scope.postMessage({id:data.id,leaves:planner.resolve(data.document)});}
  catch(error){scope.postMessage({id:data.id,error:error instanceof Error?error.message:"Placement indisponible."});}
};
