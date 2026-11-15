// Twenty illustrated pockets, one selection and its actions.
import {el,createButton,POCKET_COLUMNS,POCKET_CAPACITY} from "./controls.ts";
export {pocketNext,panelGamepad,POCKET_COLUMNS,POCKET_CAPACITY} from "./controls.ts";
import "./pockets.css";
import {itemPortrait} from "./item-icons.ts";
import {itemName} from "#sim/items.ts";
import {critter} from "#sim/critters.ts";
import {plantOf} from "#sim/plants.ts";
import {DECOR_IDS,type DecorBaseId} from "#sim/catalogue.ts";
import {toolLeft,durability,heldTool} from "#sim/tools.ts";
import type {VillageState} from "#sim/store.ts";

export type PocketPorts={
 drop?:(item:string)=>void;
 install?:(item:DecorBaseId)=>void;
 recipient?:()=>{id:string;name:string}|null;
 offer?:(item:string,resident:string)=>void;
 hold?:(tool:string|null)=>void;
};
export function pocketsPage(s:Readonly<VillageState>,selected:number,ports:PocketPorts,choose:(index:number,actions:boolean)=>void){
 const element=el("div","pockets-page"),grid=el("div","pocket-grid");grid.dataset.testid="pocket-grid";grid.setAttribute("role","grid");grid.setAttribute("aria-label","Les vingt cases de tes poches");grid.setAttribute("aria-rowcount","4");grid.setAttribute("aria-colcount",String(POCKET_COLUMNS));
 let selectedButton:HTMLButtonElement|undefined;
 for(let row=0;row<POCKET_CAPACITY/POCKET_COLUMNS;row++){
  const line=el("div","pocket-row");line.setAttribute("role","row");line.setAttribute("aria-rowindex",String(row+1));
  for(let col=0;col<POCKET_COLUMNS;col++){
   const index=row*POCKET_COLUMNS+col,p=s.pockets[index],cell=el("div","pocket-cell"),button=createButton("",()=>choose(index,true));cell.setAttribute("role","gridcell");cell.setAttribute("aria-colindex",String(col+1));cell.setAttribute("aria-selected",String(index===selected));
   button.className="pocket-slot";button.dataset.slot=String(index);button.dataset.testid=`pocket-slot-${index}`;button.tabIndex=index===selected?0:-1;button.dataset.empty=String(!p);button.setAttribute("aria-controls","pocket-selection");
   let label=p?`${itemName(p.item)}, quantité ${p.quantity}`:"Case vide";
   if(p){
    button.dataset.item=p.item;const image=itemPortrait(p.item);if(image)button.append(image);
    const caption=el("span","pocket-label",itemName(p.item));button.append(caption);
    const quantity=el("span","pocket-quantity",p.quantity>1?String(p.quantity):"");quantity.setAttribute("aria-hidden","true");button.append(quantity);
    const max=durability(p.item);if(max){const left=toolLeft(s,p.item);label+=`, ${left} ${left===1?"utilisation restante":"utilisations restantes"} sur ${max}`;const wear=el("span","pocket-wear");wear.setAttribute("aria-hidden","true");wear.style.setProperty("--wear",`${left/max*100}%`);button.append(wear);if(heldTool(s)===p.item){label+=", en main";const held=el("span","pocket-held","En main");held.setAttribute("aria-hidden","true");button.append(held);}}
   }else{const empty=el("span","pocket-empty-mark");empty.setAttribute("aria-hidden","true");button.append(empty);}
   button.setAttribute("aria-label",`${label}, case ${index+1} sur ${POCKET_CAPACITY}`);cell.append(button);line.append(cell);if(index===selected)selectedButton=button;
  }
  grid.append(line);
 }
 element.append(grid);
 const selection=el("section","pocket-selection"),p=s.pockets[selected];selection.id="pocket-selection";selection.dataset.testid="pocket-selection";selection.setAttribute("aria-labelledby","pocket-selection-title");
 const title=el("h3",undefined,p?`${itemName(p.item)} · × ${p.quantity}`:"Case vide");title.id="pocket-selection-title";selection.append(title);
 let refresh=()=>{};
 if(p){
  const max=durability(p.item);
  if(max){const left=toolLeft(s,p.item),wear=el("div","pocket-durability"),text=el("span",undefined,`${left} / ${max} ${left===1?"utilisation restante":"utilisations restantes"}`),bar=el("progress");bar.max=max;bar.value=left;bar.dataset.testid="pocket-durability";bar.setAttribute("aria-label",`Utilisations restantes : ${itemName(p.item)}`);bar.setAttribute("aria-valuetext",text.textContent!);wear.append(text,bar);selection.append(wear);}
  const actions=el("div","pocket-actions");actions.dataset.testid="pocket-actions";
  if(max&&ports.hold){const held=heldTool(s)===p.item,hold=createButton(held?"Ranger l’outil":"Tenir",()=>ports.hold!(held?null:p.item));hold.dataset.testid="pocket-hold";actions.append(hold);}
  if(DECOR_IDS.includes(p.item as DecorBaseId)&&ports.install){const install=createButton("Installer",()=>ports.install!(p.item as DecorBaseId));install.dataset.testid=`village-install-${p.item}`;actions.append(install);}
  const kind=critter(p.item)?.kind,verb=kind==="fish"||kind==="bug"?"Relâcher":plantOf(p.item)?"Planter":"Poser";
  if(ports.drop){const drop=createButton(verb,()=>ports.drop!(p.item));drop.dataset.testid=`village-drop-${selected}`;drop.setAttribute("aria-label",`${verb} : ${itemName(p.item).toLocaleLowerCase("fr")}`);actions.append(drop);}
  if(ports.offer){
   let recipient:ReturnType<NonNullable<PocketPorts["recipient"]>>=null;
   const gift=createButton("Offrir",()=>{if(recipient)ports.offer!(p.item,recipient.id);});gift.dataset.testid=`village-offer-${selected}`;
   const hint=el("p","pocket-gift-hint","Approche un voisin pour lui offrir cet objet.");hint.id="pocket-gift-hint";gift.setAttribute("aria-describedby",hint.id);
   refresh=()=>{recipient=ports.recipient?.()??null;const label=recipient?`Offrir à ${recipient.name}`:"Offrir";if(gift.textContent!==label)gift.textContent=label;gift.disabled=!recipient;hint.hidden=!!recipient;if(recipient)gift.removeAttribute("aria-describedby");else gift.setAttribute("aria-describedby",hint.id);if(gift.disabled&&document.activeElement===gift)selectedButton?.focus({preventScroll:true});};
   refresh();actions.append(gift);selection.append(actions,hint);
  }else selection.append(actions);
 }else selection.append(el("p",undefined,"Ramasse une trouvaille pour la garder ici."));
 element.append(selection,el("p","pocket-key-hint","Flèches : choisir · Entrée : actions · Échap : fermer"));
 return {element,refresh};
}
