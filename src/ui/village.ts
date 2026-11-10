import { el, createButton, bindSceneIsolation } from "./controls.ts";
import type { VillageStore } from "#save/store.ts";
import type { SceneDocument } from "../app/types.ts";
import {ITEMS, itemName} from "#sim/items.ts";
import {CRITTERS,critter} from "#sim/critters.ts";
import {plantOf} from "#sim/plants.ts";
import {MUSEUM_ROOMS,exhibited,type MuseumKind} from "#sim/museum.ts";
import {DECOR_IDS,type DecorBaseId} from "#sim/catalogue.ts";
import "./village.css";
import {herbariumPage,leafDrawing,pralinePortrait} from "./herbarium.ts";
import type {PralineLeafId} from "#sim/herbarium.ts";
import {villageSeason} from "#sim/herbarium.ts";
import {frostPage,crystalDrawing,frostLanternDrawing} from "./frost.ts";
import {matchFrost,type FrostPattern} from "#sim/frost.ts";

export type VillageChoice = {label:string;run:()=>void|Promise<unknown>;disabled?:boolean;item?:string;testid?:string};
export type VillageUiPorts = {importSave?:(text:string)=>Promise<boolean>;drop?: (item: string) => void; action?: () => void; mail?:()=>void; onClose?:()=>void;onOpen?:()=>void;install?:(item:DecorBaseId)=>void;installed?:()=>{id:string;name:string}[];range?:(id:string)=>void;key?:(e:KeyboardEvent)=>boolean};
const previews=import.meta.glob<string>("../assets/village-previews/*.png",{eager:true,query:"?url",import:"default"});
export function mountVillage(root: HTMLElement, store: VillageStore, ports: VillageUiPorts = {}) {
  let snapshot=store.snapshot;
  const dayFormat=new Intl.DateTimeFormat("fr-FR",{weekday:"long",day:"numeric",month:"long"}),timeFormat=new Intl.DateTimeFormat("fr-FR",{hour:"2-digit",minute:"2-digit"});
  const portrait=(id:string)=>{const art=id==="frostlantern"?frostLanternDrawing():pralinePortrait(id);if(art)return art;const url=previews[`../assets/village-previews/${id}.png`];if(!url)return null;const img=el("img","village-preview");img.src=url;img.alt="";img.loading="lazy";return img;};
  const element = el("aside", "village-banner"); element.dataset.jellyUi = "true"; element.dataset.testid = "village-banner";
  const date = el("span"), nuggets = el("span"); nuggets.dataset.testid = "village-nuggets";
  // The save cannot be written (unreadable, blocked, from a newer build or changed by another page): play goes on, the banner says so.
  const unsaved = el("span", "village-unsaved"); unsaved.dataset.testid = "village-unsaved"; unsaved.textContent = "Non sauvegardé"; unsaved.setAttribute("role", "status"); unsaved.hidden = true;
  const pockets = createButton("Poches", () => open("pockets")); pockets.dataset.testid="village-pockets";
  const book = createButton("Bonbonthèque", () => open("collection"));book.dataset.testid="village-collection";
  const mail=createButton("Courrier",()=>ports.mail?.());mail.dataset.testid="village-mail";
  const notebook=createButton("Carnet",()=>open(villageSeason(snapshot.day)==="frost"?"frost":"herbarium"));notebook.dataset.testid="village-herbarium";
  element.append(date, nuggets, unsaved, pockets, notebook, book, mail); root.append(element);
  const preferences=()=>{const volume=snapshot.ambience??(matchMedia("(prefers-reduced-motion: reduce)").matches?0:.05);custom={title:"Mon village",text:(store.elsewhere?"Ton village a changé dans un autre onglet. Recharge cette page pour le retrouver : ce que tu fais ici n’est plus enregistré.\n\n":store.available?"":"Ton village n’est pas enregistré dans ce navigateur pour l’instant. Exporte ta sauvegarde pour garder cette partie.\n\n")+"E ou Entrée : Action · I : Poches · R : tourner pendant la pose. L’heure réelle se règle dans Décor.",choices:[{label:"Bonbonthèque",run:()=>open("collection")},{label:"Lire le courrier",run:()=>ports.mail?.()},{label:`Moins de réflexes : ${snapshot.lessReflex?"oui":"non"}`,run:()=>{store.change(s=>{s.lessReflex=!s.lessReflex;});preferences();}},{label:`Ambiance : ${volume===0?"muet":volume===.05?"doux":"présent"}`,run:()=>{store.change(s=>{s.ambience=volume===0?.05:volume===.05?.12:0;});preferences();}},{label:"Exporter ma sauvegarde",testid:"village-export",run:exportSave},{label:"Importer une sauvegarde…",testid:"village-import",run:importSave}]};open("custom");};
  /** The save as a file: to keep, or to carry the village to another browser. */
  const exportSave=()=>{const url=URL.createObjectURL(new Blob([store.exportText()],{type:"application/json"})),link=el("a");link.href=url;link.download=`village-bonbon-${snapshot.day}.json`;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);custom={title:"Sauvegarde exportée",text:`Le fichier village-bonbon-${snapshot.day}.json contient tout ton village. Importe-le ici ou dans un autre navigateur pour le retrouver.`,choices:[{label:"Retour",run:preferences}]};open("custom");};
  const importSave=()=>{const input=el("input");input.type="file";input.accept="application/json,.json";input.addEventListener("change",async()=>{const file=input.files?.[0];if(!file)return;const text=await file.text();
    custom={title:"Remplacer ton village ?",text:"Pépites, poches, amitiés, carnet et courrier seront remplacés par ceux du fichier. Exporte d'abord ta sauvegarde si tu veux la garder.",choices:[{label:"Remplacer",testid:"village-import-confirm",run:async()=>{custom={title:"Import en cours…",text:"Ton village arrive depuis le fichier.",choices:[]};open("custom");try{const saved=ports.importSave?await ports.importSave(text):(store.importText(text),true);custom=saved?{title:"Village importé",text:"Ton village est revenu tel qu'il était dans le fichier.",choices:[{label:"Retour",run:preferences}]}:{title:"Village importé, non enregistré",text:"Ton village est en place, mais ce navigateur n'a pas pu l'enregistrer. Exporte ta sauvegarde pour la garder.",choices:[{label:"Retour",run:preferences}]};}catch(error){custom={title:"Import impossible",text:`${error instanceof Error?error.message:String(error)} Ton village n'a pas changé.`,choices:[{label:"Retour",run:preferences}]};}open("custom");}},{label:"Annuler",run:preferences}]};open("custom");});input.click();};

  const options=createButton("Village",preferences);options.dataset.testid="village-options";element.append(options);
  const panel=el("section","village-panel"); panel.dataset.jellyUi="true";panel.dataset.testid="village-panel";panel.setAttribute("role","dialog");panel.setAttribute("aria-modal","true");panel.setAttribute("aria-label","Poches");panel.hidden=true;root.append(panel);
  const prompt=el("div","village-target");prompt.dataset.testid="village-target";prompt.hidden=true;root.append(prompt);
  let tab:"pockets"|"collection"|"custom"|"herbarium"|"frost"="pockets",returnFocus:HTMLElement|null=null,frostMessage="";
  /** The Bonbonthèque's rooms: found items, the museum's three families, and the shells, which are only noted. */
  let room:"items"|MuseumKind|"shell"="items";
  let custom:{title:string;text:string;choices:VillageChoice[];leaf?:PralineLeafId;crystal?:FrostPattern}={title:"",text:"",choices:[]};
  const inert=new Map<HTMLElement,boolean>();
  function restoreInert(){for(const [node,value] of inert)node.inert=value;inert.clear();}
  function paint(){
    if(panel.hidden)return;const s=snapshot,focused=panel.contains(document.activeElement)?(document.activeElement as HTMLElement).dataset.testid:null;
    const close=createButton("Fermer",()=>shut());close.dataset.testid="village-close";
    const restoreFocus=()=>{if(focused)panel.querySelector<HTMLElement>(`[data-testid="${focused}"]:not(:disabled)`)?.focus({preventScroll:true});if(!panel.contains(document.activeElement))close.focus({preventScroll:true});};
    if(tab==="herbarium"||tab==="frost"){
      const nav=el("nav","notebook-nav");nav.setAttribute("aria-label","Promenades du carnet");
      for(const [id,label,target] of [["praline","Praliné","herbarium"],["frost","Givre","frost"]] as const){const b=createButton(label,()=>open(target));b.dataset.testid=`notebook-${id}`;b.setAttribute("aria-pressed",String(tab===target));nav.append(b);}
      const page=tab==="herbarium"?herbariumPage(s,()=>{store.change(s=>{s.herbarium.started=true;});store.flush();}):frostPage(s,active=>{frostMessage="";store.change(s=>{s.frost.replay=active;});store.flush();},(a,b)=>{let matched=false;store.change(s=>{matched=matchFrost(s,a,b);});frostMessage=matched?"Les deux étoiles correspondent. Retrouve leur lumière au salon de thé.":"Regarde les branches : l'une a quatre branches et un losange, l'autre en a six. Essaie une autre fenêtre, tes observations sont conservées.";store.flush();paint();},frostMessage);
      panel.replaceChildren(el("h2",undefined,tab==="frost"?"Promenade du givre":"Herbier de praliné"),close,nav,page);restoreFocus();return;
    }
    if(tab==="custom"){
      panel.replaceChildren(el("h2",undefined,custom.title),close,el("p","village-dialogue",custom.text));
      if(custom.leaf)panel.append(leafDrawing([custom.leaf]));
      if(custom.crystal)panel.append(crystalDrawing(custom.crystal));
      custom.choices.forEach((choice,i)=>{const b=createButton(choice.label,choice.run);b.dataset.testid=choice.testid??`village-choice-${i}`;b.disabled=!!choice.disabled;const image=choice.item?portrait(choice.item):null;if(image)b.prepend(image);panel.append(b);});restoreFocus();return;
    }
    if(tab==="collection"){
      const hall=MUSEUM_ROOMS.find(r=>r.kind===room),species=room==="items"?[]:CRITTERS.filter(c=>c.kind===room);
      const count=room==="items"?`${ITEMS.filter(i=>s.collection[i.id]).length} / ${ITEMS.length}`:hall?`${exhibited(s,hall.kind)} exposé${exhibited(s,hall.kind)>1?"s":""} / ${species.length}`:`${species.filter(c=>s.collection[c.id]).length} / ${species.length}`;
      const nav=el("nav","notebook-nav");nav.setAttribute("aria-label","Salles de la Bonbonthèque");
      for(const [id,label] of [["items","Objets"],["fish","Poissons"],["bug","Insectes"],["fossil","Fossiles"],["shell","Coquillages"]] as const){const b=createButton(label,()=>{room=id;paint();});b.dataset.testid=`collection-${id}`;b.setAttribute("aria-pressed",String(room===id));nav.append(b);}
      panel.replaceChildren(el("h2",undefined,`Bonbonthèque · ${hall?.name??(room==="items"?"Objets":"Coquillages")} · ${count}`),close,nav);
      if(hall)panel.append(el("p","village-dialogue",hall.description));
      const list=el("div","village-grid");list.dataset.testid="collection-room";
      if(room==="items")for(const {id,name,description} of ITEMS){const row=el("article","village-item");const image=s.collection[id]?portrait(id):null;if(image)row.append(image);row.append(el("strong",undefined,s.collection[id]?name:"À découvrir"),el("p",undefined,s.collection[id]?description:""));if(s.collection[id])row.append(el("small",undefined,`Trouvé le ${s.collection[id]}`));list.append(row);}
      else for(const {id,name,description} of species){
        const found=s.collection[id],given=s.museum.donated[id],row=el("article","village-item");row.dataset.species=id;if(given)row.dataset.exhibited=given;
        row.append(el("strong",undefined,found?name:"À découvrir"),el("p",undefined,found?description:""));
        if(found)row.append(el("small",undefined,`Trouvé le ${found}`));
        if(given)row.append(el("small",undefined,`Exposé depuis le ${given}`));
        list.append(row);
      }
      panel.append(list);restoreFocus();return;
    }
    const title=el("h2",undefined,`Poches · ${s.pockets.length} / 20`);
    panel.replaceChildren(title,close);
    const list=el("div","village-grid");
    if(tab==="pockets"){
      if(!s.pockets.length)list.append(el("p",undefined,"Tes poches attendent leurs premières trouvailles."));
      s.pockets.forEach((p,i)=>{
        const row=el("article","village-item");row.dataset.item=p.item;
        const image=portrait(p.item)??el("span","village-portrait",itemName(p.item).slice(0,1));
        row.append(image,el("strong",undefined,itemName(p.item)),el("span",undefined,`× ${p.quantity}`));
        if(DECOR_IDS.includes(p.item as DecorBaseId)){const install=createButton("Installer",()=>ports.install?.(p.item as DecorBaseId));install.dataset.testid=`village-install-${p.item}`;row.append(install);}
        const kind=critter(p.item)?.kind,verb=kind==="fish"||kind==="bug"?"Relâcher":plantOf(p.item)?"Planter":"Jeter",drop=createButton(verb,()=>ports.drop?.(p.item));drop.setAttribute("aria-label",`${verb} : ${itemName(p.item).toLocaleLowerCase("fr")}`);drop.dataset.testid=`village-drop-${i}`;row.append(drop);list.append(row);
      });
    }
    panel.append(list);
    if(tab==="pockets")for(const installed of ports.installed?.()??[])panel.append(createButton(`Ranger · ${installed.name}`,()=>ports.range?.(installed.id)));
  }
  function open(which:typeof tab){if(panel.hidden){returnFocus=document.activeElement as HTMLElement;ports.onOpen?.();for(const node of [...root.children,document.querySelector("#viewport")])if(node instanceof HTMLElement&&node!==panel){inert.set(node,node.inert);node.inert=true;}}tab=which;panel.hidden=false;panel.setAttribute("aria-label",which==="custom"?custom.title:which==="pockets"?"Poches":which==="herbarium"?"Herbier de praliné":which==="frost"?"Promenade du givre":"Bonbonthèque");paint();if(!panel.contains(document.activeElement))panel.querySelector<HTMLButtonElement>("button")?.focus();}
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
    const target=e.target as HTMLElement;
    if(target.closest("input,textarea,select,[contenteditable=true],[role=dialog]"))return;
    // Returning from the notebook focuses its banner button. E and I still belong to play;
    // Enter keeps the native button action, and other panels keep their own shortcuts.
    const button=target.closest("button");if(button&&(!element.contains(button)||e.key==="Enter"))return;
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
      if(unsaved.hidden!==store.available)unsaved.hidden=store.available;
      const unsavedText=store.elsewhere?"Modifié dans un autre onglet":"Non sauvegardé";if(unsaved.textContent!==unsavedText)unsaved.textContent=unsavedText;
      element.dataset.day = s.day;
    },
    target(label:string|null,x=0,y=0){prompt.hidden=!label;prompt.textContent=label;prompt.style.left=`${x}px`;prompt.style.top=`${y}px`;},
    isOpen:()=>!panel.hidden,
    isNotebook:()=>tab==="herbarium"||tab==="frost",
    notebook:(walk:"praline"|"frost"="praline")=>open(walk==="frost"?"frost":"herbarium"),
    /** The Bonbonthèque open on one of its rooms, as the museum's keeper shows it. */
    collection:(which:typeof room=room)=>{room=which;open("collection");},
    show(title:string,text:string,choices:VillageChoice[],leaf?:PralineLeafId,crystal?:FrostPattern){custom={title,text,choices,leaf,crystal};open("custom");},
    anchor(x?:number,y?:number){panel.classList.toggle("village-anchored",x!==undefined&&window.innerWidth>800);if(x!==undefined&&y!==undefined){panel.style.setProperty("--village-x",`${Math.max(16,Math.min(window.innerWidth-panel.offsetWidth-16,x-panel.offsetWidth/2))}px`);panel.style.setProperty("--village-y",`${Math.max(96,Math.min(window.innerHeight-panel.offsetHeight-16,y-panel.offsetHeight-16))}px`);}},
    close(){if(panel.hidden)return false;shut();return true;},
    dispose() {resizeObserver.disconnect();window.removeEventListener("resize",placeBanner);restoreInert();unsubscribe();window.removeEventListener("keydown",keys,true);stopPanel();isolate();element.remove();panel.remove();prompt.remove();store.flush();},
  };
}
