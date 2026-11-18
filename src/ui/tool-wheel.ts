import {createButton,el,wheelNext as navigateWheel,wheelPositions} from "./controls.ts";
import {itemPortrait} from "./item-icons.ts";
import {itemName} from "#sim/items.ts";
import {TOOLS,heldTool,ownedTools,toolLeft,durability} from "#sim/tools.ts";
import type {VillageState} from "#sim/store.ts";

const toolCatalogue=TOOLS.map(tool=>tool.id);

/** The short form keeps the same slots as the rendered wheel, even with an incomplete inventory. */
export function wheelNext(current:string,key:string,owned:readonly string[],catalogue:readonly string[]=toolCatalogue):string|null {
  return navigateWheel(current,key,owned,catalogue);
}

export function toolWheel(s:Readonly<VillageState>,focused:string,choose:(tool:string|null)=>void){
 const element=el("div","tool-wheel");element.dataset.testid="tool-wheel";element.setAttribute("role","toolbar");element.setAttribute("aria-label","Choisir l’outil en main");
 const held=heldTool(s),owned=ownedTools(s),ids=["empty",...owned],positions=wheelPositions([...toolCatalogue,...owned]);
 for(const id of ids){
  const tool=id==="empty"?null:id,button=createButton("",()=>choose(tool)),p=positions[id]!;
  button.className="tool-wheel-choice";button.dataset.testid=`wheel-tool-${id}`;button.dataset.wheelTool=id;button.tabIndex=id===focused?0:-1;
  button.style.gridColumn=String(p[0]+1);button.style.gridRow=String(p[1]+1);button.setAttribute("aria-pressed",String(tool===held));
  const name=tool?itemName(tool):"Mains vides",image=tool?itemPortrait(tool):null;if(image)button.append(image);
  button.append(el("span","tool-wheel-name",name));
  const left=tool?toolLeft(s,tool):0,max=tool?durability(tool):0;
  if(tool)button.append(el("span","tool-wheel-wear",`${left} / ${max}`));
  button.setAttribute("aria-label",name+(tool?`, ${left} ${left===1?"utilisation restante":"utilisations restantes"} sur ${max}`:"")+(tool!==null&&tool===held?", en main":""));element.append(button);
 }
 return element;
}

/** Shoulder-button edge; direction and A/B remain the shared menu/runtime paths. */
export function wheelGamepad(button=4){let was=false;return ()=>{const pads=[...(navigator.getGamepads?.()??[])],pad=pads.find(p=>p?.connected&&p.mapping==="standard")??pads.find(p=>p?.connected);const down=!!pad?.buttons[button]?.pressed,edge=down&&!was;was=down;return edge;};}
