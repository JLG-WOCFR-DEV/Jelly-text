// Plan 019, phase 3, lot 9: tools wear out. Each use that brings something in counts against the tool held
// (`durability` in `items.json`); at its last use the tool breaks and leaves the pockets, after doing its job.
// The save keeps the wear of the tool in use, one count per kind of tool, and how many of each have broken.
// A tool put on the ground carries its wear on its pickup (`Pickup.wear`) and finds it again when picked up.
import {ITEMS,countItem,takeItem} from "./items.ts";
import type {VillageState} from "./store.ts";

export type ToolsState={version:1;wear:Record<string,number>;broken:Record<string,number>};
/** Every tool that wears, with the uses it gives. */
export const TOOLS:readonly {id:string;durability:number}[]=ITEMS.flatMap(i=>i.durability===undefined?[]:[{id:i.id,durability:i.durability}]);
export const durability=(tool:string):number=>TOOLS.find(t=>t.id===tool)?.durability??0;
export const initialTools=():ToolsState=>({version:1,wear:{},broken:{}});
export function validateTools(raw:unknown):ToolsState{
  if(raw===undefined)return initialTools();
  const t=raw as ToolsState,counts=(o:unknown,max:(id:string)=>number)=>!!o&&typeof o==="object"&&!Array.isArray(o)&&Object.entries(o).every(([id,n])=>durability(id)>0&&Number.isSafeInteger(n)&&(n as number)>=0&&(n as number)<=max(id));
  // A tool in use has at least one use left: at its last one it breaks and its count starts again.
  if(!t||typeof t!=="object"||t.version!==1||!counts(t.wear,id=>durability(id)-1)||!counts(t.broken,()=>999999))throw Error("Usure des outils invalide.");
  return structuredClone({version:1,wear:t.wear,broken:t.broken});
}
/**
 * Wear belongs to the tool in use. When the last tool of a kind has left the pockets without breaking (put down,
 * offered), its wear leaves with it: a tool made or bought afterwards is new. The village's validation applies this
 * after every change, whatever took the tool away.
 */
export function settleTools(tools:ToolsState,pockets:readonly {item:string}[]):ToolsState{
  for(const tool of Object.keys(tools.wear))if(!pockets.some(p=>p.item===tool))delete tools.wear[tool];
  return tools;
}
/** Uses left in the tool in use, or 0 when none is in the pockets. */
export const toolLeft=(s:Pick<VillageState,"pockets"|"tools">,tool:string):number=>countItem(s,tool)?durability(tool)-(s.tools.wear[tool]??0):0;
/**
 * Counts one use of a tool of the pockets. Returns true when that use broke it: the tool leaves the pockets and
 * the next one of its kind, if any, starts new. A tool that is not in the pockets, or does not wear, counts nothing.
 */
export function useTool(s:VillageState,tool:string):boolean{
  const max=durability(tool);if(!max||!countItem(s,tool))return false;
  const wear=(s.tools.wear[tool]??0)+1;
  if(wear<max){s.tools.wear[tool]=wear;return false;}
  s.pockets=takeItem(s.pockets,tool)!;delete s.tools.wear[tool];s.tools.broken[tool]=(s.tools.broken[tool]??0)+1;return true;
}
