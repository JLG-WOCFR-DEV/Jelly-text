import type {WebGPURenderer} from "three/webgpu";
import {BiscuitRoom} from "../graphics/biscuit-room.ts";
import {DECOR_IDS,RECIPES} from "#sim/catalogue.ts";
import {itemName} from "#sim/items.ts";
import {finishes,type Finish,emptyHome,homeWidth,craftAtHome,placeHomeItem,rearrangeHome,expandHome,expansionPrices,moveHomeItem} from "#sim/home.ts";
import type {VillageStore} from "#save/store.ts";
import type {VillageState} from "#sim/store.ts";

export function homeVisit(store:VillageStore,freeze:(value:boolean)=>void){
  let room:BiscuitRoom|undefined,dialog:HTMLDialogElement|undefined,x=0,z=0;
  type GuestRoom={floor?:string;inscription?:string;width?:number;title:string;description:string;tint:string;pieces:ReturnType<typeof emptyHome>["furniture"];exhibits?:{name:string;image?:string;date:string}[]};
  let guest:GuestRoom|undefined,index=0;
  let previousFocus:HTMLElement|null=null;
  function leave(){
    if(!room)return;
    dialog?.remove();dialog=undefined;room.dispose();room=undefined;
    guest=undefined;index=0;freeze(false);previousFocus?.focus();
  }
  function paint(message=""){
    if(!room||!dialog)return;
    const state=store.snapshot,h=state.home??emptyHome(),w=guest?(guest.width??4):homeWidth(h);
    room.set(w,guest?.pieces??h.furniture,guest?.tint??finishes[h.wall??"fraise"],guest?guest.floor??finishes.biscuit:finishes[h.floor??"biscuit"]);room.position(x,z);room.inscription(guest?.inscription??"");
    const oldFocus=(document.activeElement as HTMLElement)?.textContent;
    dialog.replaceChildren();
    const title=document.createElement("h2");title.textContent=guest?.title??"Ma boîte à biscuits";
    const location=document.createElement("output");location.textContent=`Case ${x+1}, ${z+1} · ${w} × ${w}. ${message}`;
    dialog.append(title,location);
    const button=(name:string,fn:()=>void)=>{
      const b=document.createElement("button");b.textContent=name;b.onclick=fn;dialog!.append(b);return b;
    };
    const mutate=(fn:(s:VillageState)=>boolean)=>{
      let ok=false;store.change(s=>{ok=fn(s);});paint(ok?"Enregistré.":"Vérifie tes ingrédients, tes pépites ou la place disponible.");
    };
    for(const [name,dx,dz] of [["Nord",0,-1],["Ouest",-1,0],["Est",1,0],["Sud",0,1]] as const){
      button(name,()=>{x=Math.min(w-1,Math.max(0,x+dx));z=Math.min(w-1,Math.max(0,z+dz));paint();});
    }
    if(guest){
      const exhibit=guest.exhibits?.[index];
      location.textContent=exhibit?`${exhibit.name} · Découverte le ${exhibit.date} · ${index+1}/${guest.exhibits!.length}`:guest.description;
      if(exhibit){
        button("Bocal précédent",()=>{index--;paint();}).disabled=index===0;
        button("Bocal suivant",()=>{index++;paint();}).disabled=index===guest.exhibits!.length-1;
        room.showExhibit(exhibit.image);
      }
      button("Sortir",leave);
      [...dialog.querySelectorAll("button")].find(b=>b.textContent===oldFocus&&!b.disabled)?.focus({preventScroll:true});
      return;
    }
    const f=h.furniture.find(f=>f.x===x&&f.z===z);
    if(f){
      button("Tourner "+itemName(f.item),()=>mutate(s=>rearrangeHome(s,x,z,false)));
      button("Reprendre "+itemName(f.item),()=>mutate(s=>rearrangeHome(s,x,z,true)));
    }else for(const id of DECOR_IDS.filter(id=>state.pockets.some(p=>p.item===id))){
      button("Poser "+itemName(id),()=>mutate(s=>placeHomeItem(s,id,x,z)));
    }
    for(const deposit of [true,false])for(const id of new Set((deposit?state.pockets:h.cupboard).map(p=>p.item))){
      button((deposit?"Ranger ":"Sortir du placard · ")+itemName(id),()=>mutate(s=>moveHomeItem(s,id,deposit)));
    }
    for(const id of state.recipes.filter(id=>RECIPES[id]))
      button("Fabriquer "+itemName(id),()=>mutate(s=>craftAtHome(s,id)));
    for(const surface of ["wall","floor"] as const){
      const label=document.createElement("label");
      label.textContent=surface==="wall"?"Glaçage des murs ":"Parfum du sol ";
      const select=document.createElement("select");
      for(const name of Object.keys(finishes))select.add(new Option(name,name));
      select.value=h[surface]??(surface==="wall"?"fraise":"biscuit");
      select.onchange=()=>{
        store.change(s=>{(s.home??=emptyHome())[surface]=select.value as Finish;});
        paint("Décoration enregistrée.");
        dialog?.querySelector<HTMLSelectElement>('[name="'+surface+'"]')?.focus();
      };
      select.name=surface;label.append(select);dialog.append(label);
    }
    const cost=expansionPrices[h.size];
    if(cost!==undefined)button(`Agrandir · ${cost} pépites`,()=>mutate(expandHome)).disabled=state.nuggets<cost;
    button("Sortir",leave);
    [...dialog.querySelectorAll("button")].find(b=>b.textContent===oldFocus)?.focus({preventScroll:true});
  }
  function enter(destination?:GuestRoom){
    if(room)return;
    guest=destination;index=0;previousFocus=document.activeElement instanceof HTMLElement?document.activeElement:null;
    freeze(true);room=new BiscuitRoom();dialog=document.createElement("dialog");
    dialog.className="biscuit-controls";dialog.setAttribute("aria-label",guest?.title??"Ma maison");
    dialog.addEventListener("cancel",e=>{e.preventDefault();leave();});
    dialog.addEventListener("keydown",e=>{
      const v:Record<string,[number,number]>={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowDown:[0,1],ArrowUp:[0,-1]};
      const step=v[e.key];if(!step)return;
      e.preventDefault();e.stopPropagation();
      const side=guest?(guest.width??4):homeWidth(store.snapshot.home??emptyHome());
      x=Math.max(0,Math.min(side-1,x+step[0]));z=Math.max(0,Math.min(side-1,z+step[1]));paint();
    });
    x=0;z=guest?(guest.width??4)-1:homeWidth(store.snapshot.home??emptyHome())-1;
    document.body.append(dialog);paint();dialog.showModal();
  }
  return {enter,leave,render(renderer:WebGPURenderer,aspect:number){if(!room)return false;room.render(renderer,aspect);return true;}};
}
