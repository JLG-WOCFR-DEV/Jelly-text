import { el, createButton, bindSceneIsolation } from "./controls.ts";
import type { VillageStore } from "../village/store.ts";
import type { SceneDocument } from "../app/types.ts";
import {ITEMS, itemName} from "../village/items.ts";
import {DECOR_IDS,type DecorBaseId} from "../village/catalogue.ts";
import "./village.css";

export type VillageChoice = {label:string;run:()=>void|Promise<unknown>;disabled?:boolean;item?:string};
export type VillageUiPorts = {drop?: (item: string) => void; action?: () => void; mail?:()=>void; onClose?:()=>void;onOpen?:()=>void;install?:(item:DecorBaseId)=>void;installed?:()=>{id:string;name:string}[];range?:(id:string)=>void;key?:(e:KeyboardEvent)=>boolean};
const previews=import.meta.glob<string>("../assets/village-previews/*.png",{eager:true,query:"?url",import:"default"});
export function mountVillage(root: HTMLElement, store: VillageStore, ports: VillageUiPorts = {}) {
  let snapshot=store.snapshot;
  const dayFormat=new Intl.DateTimeFormat("fr-FR",{weekday:"long",day:"numeric",month:"long"}),timeFormat=new Intl.DateTimeFormat("fr-FR",{hour:"2-digit",minute:"2-digit"});
  const portrait=(id:string)=>{const url=previews[`../assets/village-previews/${id}.png`];if(!url)return null;const img=el("img","village-preview");img.src=url;img.alt="";img.loading="lazy";return img;};
  const element = el("aside", "village-banner"); element.dataset.jellyUi = "true"; element.dataset.testid = "village-banner";
  const date = el("span"), nuggets = el("span"); nuggets.dataset.testid = "village-nuggets";
  const pockets = createButton("Poches", () => open("pockets")); pockets.dataset.testid="village-pockets";
  const book = createButton("Bonbonthèque", () => open("collection"));book.dataset.testid="village-collection";
  const mail=createButton("Courrier",()=>ports.mail?.());mail.dataset.testid="village-mail";
  element.append(date, nuggets, pockets, book, mail); root.append(element);
  const preferences=()=>{const volume=snapshot.ambience??(matchMedia("(prefers-reduced-motion: reduce)").matches?0:.05);custom={title:"Mon village",text:"E ou Entrée : Action · I : Poches · R : tourner pendant la pose. L’heure réelle se règle dans Décor.",choices:[{label:"Bonbonthèque",run:()=>open("collection")},{label:"Lire le courrier",run:()=>ports.mail?.()},{label:`Moins de réflexes : ${snapshot.lessReflex?"oui":"non"}`,run:()=>{store.change(s=>{s.lessReflex=!s.lessReflex;});preferences();}},{label:`Ambiance : ${volume===0?"muet":volume===.05?"doux":"présent"}`,run:()=>{store.change(s=>{s.ambience=volume===0?.05:volume===.05?.12:0;});preferences();}}]};open("custom");};
  const options=createButton("Village",preferences);options.dataset.testid="village-options";element.append(options);
  const panel=el("section","village-panel"); panel.dataset.jellyUi="true";panel.dataset.testid="village-panel";panel.setAttribute("role","dialog");panel.setAttribute("aria-modal","true");panel.setAttribute("aria-label","Poches");panel.hidden=true;root.append(panel);
  const prompt=el("div","village-target");prompt.dataset.testid="village-target";prompt.hidden=true;root.append(prompt);
  let tab:"pockets"|"collection"|"custom"="pockets",returnFocus:HTMLElement|null=null;
  let custom:{title:string;text:string;choices:VillageChoice[]}={title:"",text:"",choices:[]};
  const inert=new Map<HTMLElement,boolean>();
  function restoreInert(){for(const [node,value] of inert)node.inert=value;inert.clear();}
  function paint(){
    if(panel.hidden)return;const s=snapshot,focused=panel.contains(document.activeElement)?(document.activeElement as HTMLElement).dataset.testid:null;
    const close=createButton("Fermer",()=>shut());close.dataset.testid="village-close";
    if(tab==="custom"){
      panel.replaceChildren(el("h2",undefined,custom.title),close,el("p","village-dialogue",custom.text));
      custom.choices.forEach((choice,i)=>{const b=createButton(choice.label,choice.run);b.dataset.testid=`village-choice-${i}`;b.disabled=!!choice.disabled;const image=choice.item?portrait(choice.item):null;if(image)b.prepend(image);panel.append(b);});if(focused)panel.querySelector<HTMLElement>(`[data-testid="${focused}"]`)?.focus({preventScroll:true});return;
    }
    const title=el("h2",undefined,tab==="pockets"?`Poches · ${s.pockets.length} / 20`:`Bonbonthèque · ${Object.keys(s.collection).length} / ${ITEMS.length}`);
    panel.replaceChildren(title,close);
    const list=el("div","village-grid");
    if(tab==="pockets"){
      if(!s.pockets.length)list.append(el("p",undefined,"Tes poches attendent leurs premières trouvailles."));
      s.pockets.forEach((p,i)=>{
        const row=el("article","village-item");row.dataset.item=p.item;
        const preview=previews[`../assets/village-previews/${p.item}.png`],portrait=preview?el("img","village-preview"):el("span","village-portrait",itemName(p.item).slice(0,1));if(portrait instanceof HTMLImageElement){portrait.src=preview!;portrait.alt="";}
        row.append(portrait,el("strong",undefined,itemName(p.item)),el("span",undefined,`× ${p.quantity}`));
        if(DECOR_IDS.includes(p.item as DecorBaseId)){const install=createButton("Installer",()=>ports.install?.(p.item as DecorBaseId));install.dataset.testid=`village-install-${p.item}`;row.append(install);}
        const drop=createButton("Jeter",()=>ports.drop?.(p.item));drop.setAttribute("aria-label",`Jeter un ${itemName(p.item).toLocaleLowerCase("fr")}`);drop.dataset.testid=`village-drop-${i}`;row.append(drop);list.append(row);
      });
    }else for(const [id,name,description] of ITEMS){const row=el("article","village-item");const image=s.collection[id]?portrait(id):null;if(image)row.append(image);row.append(el("strong",undefined,s.collection[id]?name:"À découvrir"),el("p",undefined,s.collection[id]?description:""));if(s.collection[id])row.append(el("small",undefined,`Trouvé le ${s.collection[id]}`));list.append(row);}
    panel.append(list);
    if(tab==="pockets")for(const installed of ports.installed?.()??[])panel.append(createButton(`Ranger · ${installed.name}`,()=>ports.range?.(installed.id)));
  }
  function open(which:typeof tab){if(panel.hidden){returnFocus=document.activeElement as HTMLElement;ports.onOpen?.();for(const node of [...root.children,document.querySelector("#viewport")])if(node instanceof HTMLElement&&node!==panel){inert.set(node,node.inert);node.inert=true;}}tab=which;panel.hidden=false;panel.setAttribute("aria-label",which==="custom"?custom.title:which==="pockets"?"Poches":"Bonbonthèque");paint();if(!panel.contains(document.activeElement))panel.querySelector<HTMLButtonElement>("button")?.focus();}
  function shut(){panel.hidden=true;restoreInert();ports.onClose?.();returnFocus?.focus({preventScroll:true});}
  const stopPanel=bindSceneIsolation(panel),unsubscribe=store.subscribe(()=>{snapshot=store.snapshot;paint();});
  const keys=(e:KeyboardEvent)=>{
    if(element.hidden||e.ctrlKey||e.metaKey||e.altKey)return;
    if(ports.key?.(e)){e.preventDefault();e.stopImmediatePropagation();return;}
    if(!panel.hidden){
      if(["ArrowDown","ArrowUp","Home","End"].includes(e.key)){const buttons=[...panel.querySelectorAll<HTMLButtonElement>("button:not(:disabled)")];const i=buttons.indexOf(document.activeElement as HTMLButtonElement);const next=e.key==="Home"?0:e.key==="End"?buttons.length-1:(i+(e.key==="ArrowUp"?-1:1)+buttons.length)%buttons.length;e.preventDefault();e.stopImmediatePropagation();buttons[next]?.focus();}
      if(e.key==="Escape"){e.preventDefault();e.stopImmediatePropagation();shut();}
      if(e.key==="Tab"){const buttons=[...panel.querySelectorAll<HTMLButtonElement>("button:not(:disabled)")];const n=buttons.indexOf(document.activeElement as HTMLButtonElement);e.preventDefault();buttons[(n+(e.shiftKey?-1:1)+buttons.length)%buttons.length]?.focus();}
      return;
    }
    if((e.target as HTMLElement).closest("input,textarea,select,[contenteditable=true],button,[role=dialog]"))return;
    if(e.key.toLowerCase()==="i"){e.preventDefault();e.stopImmediatePropagation();open("pockets");}
    else if((e.key.toLowerCase()==="e"||e.key==="Enter")&&!e.repeat){e.preventDefault();e.stopImmediatePropagation();ports.action?.();}
  };
  window.addEventListener("keydown",keys,true);
  const isolate = bindSceneIsolation(element);
  const toolbar=root.querySelector<HTMLElement>("[data-testid=chrome-toolbar]");
  const placeBanner=()=>{if(toolbar)element.style.top=`${Math.ceil(toolbar.getBoundingClientRect().bottom)+8}px`;};
  const resizeObserver=new ResizeObserver(placeBanner);if(toolbar)resizeObserver.observe(toolbar);window.addEventListener("resize",placeBanner);placeBanner();
  let previousNuggets=store.snapshot.nuggets;
  let dateStamp="";
  return {element,
    render(doc: Readonly<SceneDocument>, live: boolean) {
      element.hidden = !live || doc.floor !== "town" || !doc.objects.some(o => o.villager);
      if (element.hidden) {if(!panel.hidden)shut();prompt.hidden=true;return;}
      const s = snapshot, now = new Date(),stamp=`${s.day}:${s.realTime}:${now.getHours()}:${now.getMinutes()}`;
      if(stamp!==dateStamp){dateStamp=stamp;date.textContent=dayFormat.format(new Date(`${s.day}T12:00:00`))+(s.realTime?` · ${timeFormat.format(now)}`:"");}
      if(nuggets.textContent!==`${s.nuggets} pépites`)nuggets.textContent = `${s.nuggets} pépites`;
      if(s.nuggets!==previousNuggets){if(!matchMedia("(prefers-reduced-motion: reduce)").matches)nuggets.animate?.([{transform:"scale(1)"},{transform:"scale(1.08)"},{transform:"scale(1)"}],{duration:180});previousNuggets=s.nuggets;}
      element.dataset.day = s.day;
    },
    target(label:string|null,x=0,y=0){prompt.hidden=!label;prompt.textContent=label;prompt.style.left=`${x}px`;prompt.style.top=`${y}px`;},
    isOpen:()=>!panel.hidden,
    show(title:string,text:string,choices:VillageChoice[]){custom={title,text,choices};open("custom");},
    anchor(x?:number,y?:number){panel.classList.toggle("village-anchored",x!==undefined&&window.innerWidth>800);if(x!==undefined&&y!==undefined){panel.style.setProperty("--village-x",`${Math.max(16,Math.min(window.innerWidth-panel.offsetWidth-16,x-panel.offsetWidth/2))}px`);panel.style.setProperty("--village-y",`${Math.max(96,Math.min(window.innerHeight-panel.offsetHeight-16,y-panel.offsetHeight-16))}px`);}},
    close(){if(panel.hidden)return false;shut();return true;},
    dispose() {resizeObserver.disconnect();window.removeEventListener("resize",placeBanner);restoreInert();unsubscribe();window.removeEventListener("keydown",keys,true);stopPanel();isolate();element.remove();panel.remove();prompt.remove();store.flush();},
  };
}
