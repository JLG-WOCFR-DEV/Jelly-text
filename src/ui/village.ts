import {freshWalk,walks,type WarmSeason} from "#sim/summer-walk.ts";
import { el, createButton, bindSceneIsolation, menuNext } from "./controls.ts";
import type { VillageStore } from "#save/store.ts";
import type { SceneDocument } from "../app/types.ts";
import {ITEMS, itemName,countItem} from "#sim/items.ts";
import {CRITTERS,critter} from "#sim/critters.ts";
import {plantOf,PLANT_IDS,FLOWERS} from "#sim/plants.ts";
import {MUSEUM_ROOMS,exhibited,type MuseumKind} from "#sim/museum.ts";
import {pocketsPage,pocketNext,panelGamepad,type PocketPorts} from "./pockets.ts";
import {conversationLine} from "./conversation.ts";
import "./conversation.css";
import {toolWheel,wheelNext,wheelGamepad} from "./tool-wheel.ts";
import {TOOLS,heldTool,ownedTools} from "#sim/tools.ts";
import "./tool-wheel.css";
import "./village.css";
import {herbariumPage,leafDrawing} from "./herbarium.ts";
import {itemPortrait} from "./item-icons.ts";
import type {PralineLeafId} from "#sim/herbarium.ts";
import {villageSeason} from "#sim/herbarium.ts";
import {frostPage,crystalDrawing} from "./frost.ts";
import {matchFrost,type FrostPattern} from "#sim/frost.ts";
import {RECIPES} from "#sim/catalogue.ts";
import {soundEnabled,setSoundEnabled,onSoundChange} from "../jelly-sound.ts";
import {mountJourney} from "./journey.ts";

export type VillageMap={width:number;depth:number;terrain:readonly string[];player:{i:number;j:number;ground:string}|null;places:readonly {name:string;i:number;j:number}[]};

/** Small functional pictograms, in the chrome's existing 24 px stroke grammar. */
function phoneGlyph(kind:string){
  const paths:Record<string,string>={photo:"M2 7h5l2-3h6l2 3h5v13H2z M15 13a3 3 0 1 1-6 0 3 3 0 0 1 6 0",phone:"M7 3h10v18H7z M10 6h4 M11 18h2",map:"M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2z M9 3v16 M15 5v16",book:"M4 4h7l1 2 1-2h7v16h-7l-1 1-1-1H4z M12 6v15",notebook:"M6 3h14v18H6z M3 7h6 M3 12h6 M3 17h6 M12 8h4 M12 12h4",mail:"M3 5h18v14H3z M3 5l9 8 9-8",recipes:"M6 3h12v18H6z M9 7h6 M9 11h6 M9 15h4",settings:"M3 7h18 M3 17h18 M8 4v6 M16 14v6",pockets:"M5 5h14v14l-7 3-7-3z M5 9h14",tools:"M5 3l4 4-2 2-4-4 M9 9l12 12 M17 3l4 4-8 8-4-4z"};
  const svg=document.createElementNS("http://www.w3.org/2000/svg","svg"),path=document.createElementNS(svg.namespaceURI,"path");svg.setAttribute("viewBox","0 0 24 24");svg.setAttribute("aria-hidden","true");svg.setAttribute("fill","none");svg.setAttribute("stroke","currentColor");svg.setAttribute("stroke-width","1.6");svg.setAttribute("stroke-linecap","round");svg.setAttribute("stroke-linejoin","round");path.setAttribute("d",paths[kind]??paths.phone!);svg.append(path);return svg;
}

function islandMapPage(map:VillageMap|undefined){
  const page=el("div","phone-map");page.dataset.testid="phone-map";
  if(!map){page.append(el("p",undefined,"La carte sera disponible une fois sur l’île."));return page;}
  const svg=document.createElementNS("http://www.w3.org/2000/svg","svg");svg.setAttribute("viewBox",`0 0 ${map.width} ${map.depth}`);svg.setAttribute("role","img");svg.setAttribute("aria-label","Carte de l’île, nord en haut. Les numéros correspondent aux lieux de la légende.");
  const colors:Record<string,string>={sea:"#c5d4d5",river:"#90b8c3",sand:"#e8cc9c",grass:"#bec9a2",plateau:"#81966d",town:"#ead7ba"};
  for(const [ground,color] of Object.entries(colors)){let d="";for(let j=0;j<map.depth;j++)for(let i=0;i<map.width;i++)if(map.terrain[j*map.width+i]===ground)d+=`M${i} ${j}h1v1h-1z`;const path=document.createElementNS(svg.namespaceURI,"path");path.setAttribute("d",d);path.setAttribute("fill",color);svg.append(path);}
  const legend=el("ol","phone-map-places");
  for(const [index,place] of map.places.entries()){
    const dot=document.createElementNS(svg.namespaceURI,"circle"),label=document.createElementNS(svg.namespaceURI,"text");dot.setAttribute("cx",String(place.i));dot.setAttribute("cy",String(place.j));dot.setAttribute("r","2.3");dot.setAttribute("fill","#faf7f0");label.setAttribute("x",String(place.i));label.setAttribute("y",String(place.j+.95));label.setAttribute("text-anchor","middle");label.setAttribute("font-size","3");label.setAttribute("font-family","system-ui");label.setAttribute("fill","#2a2218");label.textContent=String(index+1);svg.append(dot,label);const player=map.player;
    let hint="";
    if(player){
      const dx=place.i-player.i-.5,dz=place.j-player.j-.5,distance=Math.hypot(dx,dz);
      const directions=["est","sud-est","sud","sud-ouest","ouest","nord-ouest","nord","nord-est"];
      const direction=directions[(Math.round(Math.atan2(dz,dx)/(Math.PI/4))+8)%8];
      hint=distance<1.5?" · tout près":` · ${direction}, à environ ${Math.round(distance)} cases`;
    }
    legend.append(el("li",undefined,place.name+hint));
  }
  if(map.player){const p=map.player,dot=document.createElementNS(svg.namespaceURI,"circle");dot.setAttribute("cx",String(p.i+.5));dot.setAttribute("cy",String(p.j+.5));dot.setAttribute("r","1.5");dot.setAttribute("fill","#2a2218");dot.setAttribute("stroke","#faf7f0");dot.setAttribute("stroke-width",".7");dot.setAttribute("data-testid","phone-map-player");svg.append(dot);}
  const groundNames:Record<string,string>={sea:"en mer",river:"dans la rivière",sand:"sur la plage",grass:"dans la prairie",plateau:"sur les hauteurs",town:"dans le bourg"};
  page.append(el("p","phone-map-north","Nord en haut"),svg,el("p","phone-map-position",map.player?`Le point sombre, c’est toi, ${groundNames[map.player.ground]??"sur l’île"}.`:"Ta position est hors de la carte."),legend);return page;
}

export type VillageChoice = {label:string;run:()=>void|Promise<unknown>;disabled?:boolean;item?:string;testid?:string};
export type VillageUiPorts = PocketPorts & {guided?:boolean;importSave?:(text:string)=>Promise<boolean>;action?:()=>void;mail?:()=>void;stickers?:()=>void;photo?:()=>void;address?:()=>void;landscape?:()=>void;postcard?:()=>void;onClose?:()=>void;onOpen?:()=>void;installed?:()=>{id:string;name:string}[];range?:(id:string)=>void;exploring?:()=>boolean;key?:(e:KeyboardEvent)=>boolean;map?:()=>VillageMap;hour?:()=>number|undefined;setHour?:(hour:number)=>void};
export function mountVillage(root: HTMLElement, store: VillageStore, ports: VillageUiPorts = {}) {
  let snapshot=store.snapshot;
  const dayFormat=new Intl.DateTimeFormat("fr-FR",{weekday:"short",day:"numeric",month:"short"}),timeFormat=new Intl.DateTimeFormat("fr-FR",{hour:"2-digit",minute:"2-digit"});
  const portrait=itemPortrait;
  const element = el("aside", "village-banner"); element.dataset.jellyUi = "true"; element.dataset.testid = "village-banner";
  const date = el("span"), nuggets = el("span"); nuggets.dataset.testid = "village-nuggets";
  // The save cannot be written (unreadable, blocked, from a newer build or changed by another page): play goes on, the banner says so.
  const unsaved = el("span", "village-unsaved"); unsaved.dataset.testid = "village-unsaved"; unsaved.textContent = "Non sauvegardé"; unsaved.setAttribute("role", "status"); unsaved.hidden = true;
  const pockets = createButton("Poches", () => open("pockets")); pockets.dataset.testid="village-pockets";
  const tools = createButton("Outils",()=>open("tools"));tools.dataset.testid="village-tools";tools.title="O : outils · LB à la manette";
  const book = createButton("Bonbonthèque", () => open("collection"));book.dataset.testid="village-collection";
  const mail=createButton("Courrier",()=>ports.mail?.());mail.dataset.testid="village-mail";
  const notebook=createButton("Carnet",()=>open(villageSeason(snapshot.day)==="frost"?"frost":"herbarium"));notebook.dataset.testid="village-herbarium";
  element.append(date, nuggets, unsaved); root.append(element);
  const phone=createButton("Sucrophone",()=>open("phone"));phone.dataset.testid="village-phone";phone.dataset.jellyUi="true";phone.classList.add("village-phone");phone.prepend(phoneGlyph("phone"));phone.title="P : Sucrophone · Menu à la manette";phone.setAttribute("aria-haspopup","dialog");phone.setAttribute("aria-expanded","false");phone.setAttribute("aria-controls","village-panel");root.append(phone);
  const hud=el("div","village-hud");hud.dataset.jellyUi="true";hud.append(element,phone);root.append(hud);
  const journey=ports.guided?mountJourney(root,hud):undefined;
  const mapButton=createButton("Carte de l’île",()=>open("map"));mapButton.dataset.testid="village-map";
  const recipesButton=createButton("Recettes connues",()=>open("recipes"));recipesButton.dataset.testid="village-recipes";
  const preferences=()=>{
    const volume=snapshot.ambience??(matchMedia("(prefers-reduced-motion: reduce)").matches?0:.05);
    custom={title:"Réglages",text:(store.elsewhere?"Ton village a changé dans un autre onglet. Recharge cette page pour le retrouver : ce que tu fais ici n’est plus enregistré.\n\n":store.available?"":"Ton village n’est pas enregistré dans ce navigateur pour l’instant. Exporte ta sauvegarde pour garder cette partie.\n\n")+"P : Sucrophone · I : Poches · O : Outils · E ou Entrée : Action. Pendant une pose, R tourne l’objet.",choices:[
      {label:`Son général : ${soundEnabled()?"activé":"muet"}`,testid:"phone-sound",run:()=>{setSoundEnabled(!soundEnabled());preferences();}},
      {label:`Musique horaire · ${snapshot.music===0?"muette":snapshot.music===.08?"présente":"douce"}`,run:()=>{store.change(s=>{s.music=s.music===0?.035:s.music===.08?0:.08;});preferences();}},
      {label:`Ambiance : ${volume===0?"muet":volume===.05?"doux":"présent"}`,testid:"phone-ambience",run:()=>{store.change(s=>{s.ambience=volume===0?.05:volume===.05?.12:0;});preferences();}},
      {label:`Moins de réflexes : ${snapshot.lessReflex?"oui":"non"}`,testid:"phone-reflex",run:()=>{store.change(s=>{s.lessReflex=!s.lessReflex;});preferences();}},
      {label:`Horloge : ${snapshot.realTime?"heure réelle":"heure choisie"}`,testid:"phone-clock",run:()=>{store.change(s=>{s.realTime=!s.realTime;});preferences();}},
      ...(!snapshot.realTime&&ports.setHour?[6,12,18,23].map(hour=>({label:`Choisir ${hour} h`,testid:`phone-hour-${hour}`,run:()=>{ports.setHour?.(hour);preferences();}})):[]),
      {label:"Exporter ma sauvegarde",testid:"village-export",run:exportSave},
      {label:"Importer une sauvegarde…",testid:"village-import",run:importSave},
    ]};open("custom");
  };
  /** The save as a file: to keep, or to carry the village to another browser. */
  const exportSave=()=>{const url=URL.createObjectURL(new Blob([store.exportText()],{type:"application/json"})),link=el("a");link.href=url;link.download=`village-bonbon-${snapshot.day}.json`;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);custom={title:"Sauvegarde exportée",text:`Le fichier village-bonbon-${snapshot.day}.json contient tout ton village. Importe-le ici ou dans un autre navigateur pour le retrouver.`,choices:[{label:"Retour",run:preferences}]};open("custom");};
  const importSave=()=>{const input=el("input");input.type="file";input.accept="application/json,.json";input.addEventListener("change",async()=>{const file=input.files?.[0];if(!file)return;const text=await file.text();
    custom={title:"Remplacer ton village ?",text:"Pépites, poches, amitiés, carnet et courrier seront remplacés par ceux du fichier. Exporte d'abord ta sauvegarde si tu veux la garder.",choices:[{label:"Remplacer",testid:"village-import-confirm",run:async()=>{custom={title:"Import en cours…",text:"Ton village arrive depuis le fichier.",choices:[]};open("custom");try{const saved=ports.importSave?await ports.importSave(text):(store.importText(text),true);custom=saved?{title:"Village importé",text:"Ton village est revenu tel qu'il était dans le fichier.",choices:[{label:"Retour",run:preferences}]}:{title:"Village importé, non enregistré",text:"Ton village est en place, mais ce navigateur n'a pas pu l'enregistrer. Exporte ta sauvegarde pour la garder.",choices:[{label:"Retour",run:preferences}]};}catch(error){custom={title:"Import impossible",text:`${error instanceof Error?error.message:String(error)} Ton village n'a pas changé.`,choices:[{label:"Retour",run:preferences}]};}open("custom");}},{label:"Annuler",run:preferences}]};open("custom");});input.click();};

  const options=createButton("Réglages",preferences);options.dataset.testid="village-options";
  const stickers=createButton("Gommettes",()=>ports.stickers?.());
  stickers.dataset.testid="village-stickers";
  const photo=createButton("Photo",()=>{shut();ports.photo?.();});
  const address=createButton("Mon adresse",()=>ports.address?.());
  const landscape=createButton("Aménager",()=>ports.landscape?.());
  const postcard=createButton("Carte postale",()=>ports.postcard?.());
  const phoneEntries=[mapButton,book,notebook,mail,recipesButton,options,pockets,tools,stickers,photo,address,landscape,postcard];
  for(const [i,b] of phoneEntries.entries()){b.dataset.phoneEntry=String(i);b.prepend(phoneGlyph(["map","book","notebook","mail","recipes","settings","pockets","tools","book","photo","map","tools","mail"][i]!));}
  const panel=el("section","village-panel"); panel.dataset.jellyUi="true";panel.dataset.testid="village-panel";panel.setAttribute("role","dialog");panel.setAttribute("aria-modal","true");panel.setAttribute("aria-label","Poches");panel.hidden=true;root.append(panel);
  const prompt=el("div","village-target");prompt.dataset.testid="village-target";prompt.hidden=true;root.append(prompt);
  panel.id="village-panel";
  let tab:"pockets"|"collection"|"custom"|"herbarium"|"frost"|"tools"|"catch"|"phone"|"map"|"recipes"="pockets",returnFocus:HTMLElement|null=null,frostMessage="",phoneOrigin=false,phoneFocus=0;
  let discoveries:string[]=[],afterDiscoveries:(()=>void)|undefined;
  function nextDiscovery(){if(discoveries.length>1){discoveries.shift();paint(false);panel.querySelector<HTMLButtonElement>("[data-testid=catch-continue]")?.focus();return;}const done=afterDiscoveries;discoveries=[];afterDiscoveries=undefined;shut();done?.();}
  let selectedPocket=0,pocketView:ReturnType<typeof pocketsPage>|null=null;
  const menuPad=panelGamepad();
  let wheelFocus="empty";const shoulder=wheelGamepad(),phoneMenu=wheelGamepad(9);
  const focusWheel=()=>panel.querySelector<HTMLButtonElement>(`[data-wheel-tool="${wheelFocus}"]`)?.focus({preventScroll:true});
  let focusedRecipe:string|undefined;
  const recipeRows="[data-phone-recipe]";
  const panelStops=(directional=false)=>[...panel.querySelectorAll<HTMLElement>(
    `button:not(:disabled):not([hidden]):not([tabindex="-1"]),${recipeRows}${directional?'':'[tabindex="0"]'}`,
  )];
  panel.addEventListener("focusin",event=>{
    if(!(event.target instanceof HTMLElement))return;
    const target=event.target,id=target.dataset.phoneRecipe;
    if(!id||id===focusedRecipe)return;
    const previous=panel.querySelector<HTMLElement>(`${recipeRows}[tabindex="0"]`);
    if(previous)previous.tabIndex=-1;
    target.tabIndex=0;
    focusedRecipe=id;
  });
  const focusPocket=(index:number,actions=false)=>{
    const slot=panel.querySelector<HTMLButtonElement>(`.pocket-slot[data-slot="${index}"]`),target=(actions?panel.querySelector<HTMLButtonElement>(".pocket-actions button:not(:disabled)"):null)??slot;
    target?.focus({preventScroll:true});target?.scrollIntoView({block:"nearest",inline:"nearest"});
  };
  /** The Bonbonthèque's rooms: found items, the museum's three families, and the shells, which are only noted. */
  let room:"items"|MuseumKind|"shell"|"plants"="items";
  let custom:{title:string;text:string;choices:VillageChoice[];leaf?:PralineLeafId;crystal?:FrostPattern;conversation?:boolean;voice?:(from:number,to:number)=>void}={title:"",text:"",choices:[]};
  let conversationView:ReturnType<typeof conversationLine>|null=null,conversationFor:object|null=null;
  const clearConversation=()=>{conversationView?.dispose();conversationView=null;conversationFor=null;};
  let topBoundary=12,bubbleWidth=0,bubbleHeight=0,anchorX:number|undefined,anchorY:number|undefined;
  const placeConversation=()=>{
    if(!panel.classList.contains("village-conversation"))return;
    const width=bubbleWidth||Math.min(420,innerWidth-24),height=bubbleHeight||300,x=anchorX??innerWidth/2,y=anchorY??innerHeight*.65;
    const above=y-topBoundary-24,below=innerHeight-y-24,under=above<200&&below>above;
    panel.classList.toggle("conversation-below",under);panel.style.setProperty("--conversation-room",`${Math.min(innerHeight-topBoundary-12,Math.max(144,under?below:above))}px`);
    const left=Math.max(12,Math.min(innerWidth-width-12,x-width/2)),top=Math.max(topBoundary,Math.min(innerHeight-height-12,under?y+12:y-height-12));
    panel.style.setProperty("--conversation-x",`${left}px`);panel.style.setProperty("--conversation-y",`${top}px`);panel.style.setProperty("--conversation-tail",`${Math.max(20,Math.min(width-20,x-left))}px`);
  };
  const panelLayout=new ResizeObserver(()=>{const box=panel.getBoundingClientRect();bubbleWidth=box.width;bubbleHeight=box.height;placeConversation();});panelLayout.observe(panel);
  const inert=new Map<HTMLElement,boolean>();
  function restoreInert(){for(const [node,value] of inert)node.inert=value;inert.clear();}
  function paint(keepFocus=true){
    const backFocused=(document.activeElement as HTMLElement|null)?.dataset.testid==="phone-return";
    paintBody(keepFocus);
    if(!panel.hidden&&phoneOrigin&&tab!=="phone"&&tab!=="catch"){
      const back=createButton("Retour au Sucrophone",()=>open("phone"));back.dataset.testid="phone-return";back.classList.add("phone-return");panel.prepend(back);
      if(keepFocus&&backFocused)back.focus({preventScroll:true});
    }
  }
  function paintBody(keepFocus=true){
    if(panel.hidden)return;pocketView=null;const s=snapshot,focused=keepFocus&&panel.contains(document.activeElement)?(document.activeElement as HTMLElement).dataset.testid:null;
    const talking=tab==="custom"&&!!custom.conversation;panel.classList.toggle("village-conversation",talking);panel.classList.remove("village-anchored");if(!talking){clearConversation();panel.removeAttribute("tabindex");}
    panel.classList.toggle("village-catch",tab==="catch");panel.removeAttribute("aria-describedby");
    const close=createButton("Fermer",()=>shut());close.dataset.testid="village-close";
    const restoreFocus=()=>{if(!keepFocus)return;if(focused)panel.querySelector<HTMLElement>(`[data-testid="${focused}"]:not(:disabled)`)?.focus({preventScroll:true});if(!panel.contains(document.activeElement)){if(tab==="pockets")focusPocket(selectedPocket);else if(tab==="tools")focusWheel();else close.focus({preventScroll:true});}};
    if(tab==="catch"){
      const found=critter(discoveries[0]!)!;panel.setAttribute("aria-label",`Première découverte · ${found.name}`);const card=el("div","catch-card");card.dataset.testid="catch-card";card.dataset.species=found.id;card.dataset.kind=found.kind;
      const image=portrait(found.id);if(image)card.append(image);
      const name=el("h2",undefined,found.name),phrase=el("p","catch-phrase",found.description),newcomer=el("p","catch-new","Nouveau !"),record=el("p","catch-record","Découverte ajoutée à la Bonbonthèque.");
      phrase.id="catch-description";record.id="catch-record";panel.setAttribute("aria-describedby","catch-description catch-record");
      const next=createButton(discoveries.length>1?"Prise suivante":"Continuer",nextDiscovery);next.dataset.testid="catch-continue";
      card.append(name,phrase,newcomer,record,next);panel.replaceChildren(card);if(keepFocus)next.focus({preventScroll:true});return;
    }
    if(tab==="phone"){
      const header=el("div","pocket-header");header.append(el("h2",undefined,"Sucrophone"),close);
      const entries=el("nav","phone-entries");entries.setAttribute("aria-label","Les applications du Sucrophone");entries.append(...phoneEntries);
      const identity=s.arrival?el("p","phone-page-intro",`${s.arrival.player} · ${s.arrival.island}`):null;
      panel.replaceChildren(header,...(identity?[identity]:[]),entries,el("p","pocket-key-hint","Flèches : choisir · Entrée ou A : ouvrir · Échap ou B : fermer."));restoreFocus();return;
    }
    if(tab==="map"){
      panel.replaceChildren(el("h2",undefined,"Carte de l’île"),close,islandMapPage(ports.map?.()));restoreFocus();return;
    }
    if(tab==="recipes"){
      const list=el("ul","phone-recipes");list.dataset.testid="phone-recipes";
      const known=s.recipes.filter(id=>RECIPES[id]);
      if(!focusedRecipe||!known.includes(focusedRecipe))focusedRecipe=known[0];
      for(const id of known){
        const row=el("li"),image=portrait(id);
        row.dataset.phoneRecipe=id;
        row.dataset.testid=`phone-recipe-${id}`;
        row.tabIndex=id===focusedRecipe?0:-1;
        if(image)row.append(image);
        const copy=el("div"),name=el("h3",undefined,itemName(id));copy.append(name,el("p",undefined,Object.entries(RECIPES[id]!).map(([item,n])=>`${itemName(item)} : ${countItem(s,item)} / ${n}`).join(" · ")));row.append(copy);list.append(row);
      }
      panel.replaceChildren(el("h2",undefined,"Recettes connues"),close,el("p","phone-page-intro","Les quantités indiquent ce que tu as dans tes poches. Pour fabriquer, retrouve l’atelier de la halle."),list);
      if(!list.children.length)panel.append(el("p",undefined,"Tu n’as pas encore de recette. Les voisins et la boutique t’en feront découvrir."));restoreFocus();return;
    }
    if(tab==="herbarium"||tab==="frost"){
      const nav=el("nav","notebook-nav");nav.setAttribute("aria-label","Promenades du carnet");
      for(const [id,label,target] of [["praline","Praliné","herbarium"],["frost","Givre","frost"]] as const){const b=createButton(label,()=>open(target));b.dataset.testid=`notebook-${id}`;b.setAttribute("aria-pressed",String(tab===target));nav.append(b);}
      for(const season of ["strawberry","lemon"] as WarmSeason[]){
        const route=walks[season],step=s.summer?.[season]??0;
        nav.append(createButton(route.name,()=>{
          custom={title:"Promenade "+route.name,text:step===3?"Ton souvenir et sa recette sont dans ta collection.":route.steps[step]!,choices:[{
            label:step===3?"Refaire la promenade souvenir":"Suivre la promenade",run:()=>{store.change(state=>{
              const walk=state.summer??=freshWalk();walk.active=season;
              if(walk[season]===3)walk.replay=0;else delete walk.replay;
            });shut();}
          },...(s.summer?.strawberry===3&&s.summer.lemon===3&&!s.summer.fete?[{
            label:s.summer.lantern?"Choisir la guirlande":"Plier la lanterne de la fête",run:()=>{
              if(!store.snapshot.summer?.lantern)store.change(state=>{state.summer!.lantern=true;});
              custom={title:"La fête des deux récoltes",text:"La lanterne en papier est prête. Choisis la guirlande, puis retrouve les voisins sur la place pour l’allumer.",choices:(["rose","citron"] as const).map(colour=>({
                label:"Guirlande "+colour,run:()=>{store.change(state=>{state.summer!.garland=colour;});shut();}
              }))};open("custom");
            },
          }]:[])]};open("custom");
        }));
      }
      const page=tab==="herbarium"?herbariumPage(s,()=>{store.change(s=>{s.herbarium.started=true;});store.flush();}):frostPage(s,active=>{frostMessage="";store.change(s=>{s.frost.replay=active;});store.flush();},(a,b)=>{let matched=false;store.change(s=>{matched=matchFrost(s,a,b);});frostMessage=matched?"Les deux étoiles correspondent. Retrouve leur lumière au salon de thé.":"Regarde les branches : l'une a quatre branches et un losange, l'autre en a six. Essaie une autre fenêtre, tes observations sont conservées.";store.flush();paint();},frostMessage);
      panel.replaceChildren(el("h2",undefined,tab==="frost"?"Promenade du givre":"Herbier de praliné"),close,nav,page);restoreFocus();return;
    }
    if(tab==="custom"){
      if(custom.conversation){
        if(conversationFor!==custom){clearConversation();conversationFor=custom;conversationView=conversationLine(custom.text,custom.choices,()=>panel.focus({preventScroll:true}),custom.voice);}
        const header=el("div","conversation-header");header.append(el("h2",undefined,custom.title),close);
        panel.replaceChildren(header,conversationView!.element);restoreFocus();placeConversation();return;
      }
      panel.replaceChildren(el("h2",undefined,custom.title),close,el("p","village-dialogue",custom.text));
      if(custom.leaf)panel.append(leafDrawing([custom.leaf]));
      if(custom.crystal)panel.append(crystalDrawing(custom.crystal));
      custom.choices.forEach((choice,i)=>{const b=createButton(choice.label,choice.run);b.dataset.testid=choice.testid??`village-choice-${i}`;b.disabled=!!choice.disabled;const image=choice.item?portrait(choice.item):null;if(image)b.prepend(image);panel.append(b);});restoreFocus();return;
    }
    if(tab==="collection"){
      const hall=MUSEUM_ROOMS.find(r=>r.kind===room),species=room==="items"?[]:CRITTERS.filter(c=>c.kind===room);
      const count=room==="items"?`${ITEMS.filter(i=>s.collection[i.id]).length} / ${ITEMS.length}`:room==="plants"?`${PLANT_IDS.filter(id=>s.collection[id]).length} / ${PLANT_IDS.length}`:hall?`${exhibited(s,hall.kind)} exposé${exhibited(s,hall.kind)>1?"s":""} / ${species.length}`:`${species.filter(c=>s.collection[c.id]).length} / ${species.length}`;
      const nav=el("nav","notebook-nav");nav.setAttribute("aria-label","Salles de la Bonbonthèque");
      for(const [id,label] of [["items","Objets"],["fish","Poissons"],["bug","Insectes"],["fossil","Fossiles"],["shell","Coquillages"],["plants","Plantes"]] as const){const b=createButton(label,()=>{room=id;paint();});b.dataset.testid=`collection-${id}`;b.setAttribute("aria-pressed",String(room===id));nav.append(b);}
      panel.replaceChildren(el("h2",undefined,`Bonbonthèque · ${hall?.name??(room==="items"?"Objets":room==="plants"?"Plantes":"Coquillages")} · ${count}`),close,nav);
      if(hall)panel.append(el("p","village-dialogue",hall.description));
      const list=el("div","village-grid");list.dataset.testid="collection-room";
      if(room==="items"||room==="plants")for(const {id,name,description} of room==="items"?ITEMS:PLANT_IDS.map(id=>({id,name:itemName(id),description:FLOWERS.species.find(p=>p.id===plantOf(id)!.species)!.description}))){const row=el("article","village-item");row.dataset.item=id;const image=s.collection[id]?portrait(id):null;if(image)row.append(image);row.append(el("strong",undefined,s.collection[id]?name:"À découvrir"),el("p",undefined,s.collection[id]?description:""));if(s.collection[id])row.append(el("small",undefined,`Trouvé le ${s.collection[id]}`));list.append(row);}
      else for(const {id,name,description} of species){
        const found=s.collection[id],given=s.museum.donated[id],row=el("article","village-item");row.dataset.species=id;if(given)row.dataset.exhibited=given;
        const image=found?portrait(id):null;if(image)row.append(image);row.append(el("strong",undefined,found?name:"À découvrir"),el("p",undefined,found?description:""));
        if(found)row.append(el("small",undefined,`Trouvé le ${found}`));
        if(given)row.append(el("small",undefined,`Exposé depuis le ${given}`));
        list.append(row);
      }
      panel.append(list);restoreFocus();return;
    }
    if(tab==="tools"){
      if(!["empty",...ownedTools(s)].includes(wheelFocus))wheelFocus="empty";
      const header=el("div","pocket-header");header.append(el("h2",undefined,"Outils"),close);
      panel.replaceChildren(header,toolWheel(s,wheelFocus,tool=>ports.hold?.(tool)),el("p","pocket-key-hint","Flèches : choisir · Entrée ou A : tenir · Échap ou B : fermer. O ou LB : ouvrir les outils."));
      if(!ownedTools(s).length)panel.append(el("p",undefined,"Tes outils apparaîtront ici quand tu en garderas dans tes poches."));
      restoreFocus();return;
    }
    const title=el("h2",undefined,`Poches · ${s.pockets.length} / 20`),header=el("div","pocket-header");header.append(title,close);
    pocketView=pocketsPage(s,selectedPocket,ports,(index,actions)=>{selectedPocket=index;paint(false);focusPocket(index,actions);});
    panel.replaceChildren(header,pocketView.element);
    for(const installed of ports.installed?.()??[])panel.append(createButton(`Ranger · ${installed.name}`,()=>ports.range?.(installed.id)));
    restoreFocus();
  }

  function open(which:typeof tab){
    const opening=panel.hidden,changed=tab!==which;
    if(opening){
      phoneOrigin=which==="phone";
      returnFocus=document.activeElement instanceof HTMLElement&&document.activeElement!==document.body?document.activeElement:phone;
      ports.onOpen?.();for(const node of [...root.children,document.querySelector("#viewport")])if(node instanceof HTMLElement&&node!==panel){inert.set(node,node.inert);node.inert=true;}
    }
    if(which==="phone")phoneOrigin=true;
    if(which==="tools")wheelFocus=heldTool(snapshot)??"empty";
    if(which==="recipes"&&(opening||changed))focusedRecipe=undefined;
    tab=which;panel.hidden=false;phone.setAttribute("aria-expanded",String(phoneOrigin));
    panel.setAttribute("aria-label",which==="custom"?custom.title:which==="pockets"?"Poches":which==="tools"?"Outils":which==="phone"?"Sucrophone":which==="map"?"Carte de l’île":which==="recipes"?"Recettes connues":which==="herbarium"?"Herbier de praliné":which==="frost"?"Promenade du givre":"Bonbonthèque");
    if(opening||changed)panel.scrollTop=0;
    paint(!opening&&!changed&&which!=="pockets"&&!custom.conversation);
    if(conversationView){panel.tabIndex=-1;panel.focus({preventScroll:true});}
    else if(which==="phone")phoneEntries[phoneFocus]?.focus({preventScroll:true});
    else if(which==="tools")focusWheel();
    else if(which==="pockets"&&(opening||changed))focusPocket(selectedPocket);
    else if(!panel.contains(document.activeElement))panel.querySelector<HTMLButtonElement>("button")?.focus();
  }

  function shut(){panel.hidden=true;phoneOrigin=false;phone.setAttribute("aria-expanded","false");discoveries=[];afterDiscoveries=undefined;clearConversation();restoreInert();ports.onClose?.();returnFocus?.focus({preventScroll:true});}
  const stopPanel=bindSceneIsolation(panel),unsubscribe=store.subscribe(()=>{snapshot=store.snapshot;paint();});
  for(const [i,b] of phoneEntries.entries())b.addEventListener("click",()=>{phoneFocus=i;});
  const stopSound=onSoundChange(()=>{if(!panel.hidden&&tab==="custom"&&custom.title==="Réglages")preferences();});
  const keys=(e:KeyboardEvent)=>{
    // PlayInput receives Escape first and calls close(): one key must not close the returned counter too.
    if(e.defaultPrevented&&e.key==="Escape")return;
    if(element.hidden||e.isComposing||e.ctrlKey||e.metaKey||e.altKey)return;
    if(!panel.hidden&&e.repeat&&["Enter","e","E"," "].includes(e.key)){e.preventDefault();e.stopImmediatePropagation();return;}
    if(ports.key?.(e)){e.preventDefault();e.stopImmediatePropagation();return;}
    if(!panel.hidden){
      if(tab==="catch"&&["Enter","e","E"," ","Escape"].includes(e.key)){e.preventDefault();e.stopImmediatePropagation();nextDiscovery();return;}
      if(e.key.toLowerCase()==="p"&&!e.repeat){e.preventDefault();e.stopImmediatePropagation();if(tab==="phone")shut();else if(phoneOrigin)open("phone");return;}
      if(tab==="phone"&&(document.activeElement as HTMLElement|null)?.dataset.phoneEntry!==undefined){
        const current=Number((document.activeElement as HTMLElement|null)?.dataset.phoneEntry??phoneFocus),next=menuNext(current,e.key,phoneEntries.length);
        if(next!==null){e.preventDefault();e.stopImmediatePropagation();phoneFocus=next;phoneEntries[next]?.focus({preventScroll:true});return;}
      }
      if(conversationView?.writing&&["Enter","e","E"," "].includes(e.key)){e.preventDefault();e.stopImmediatePropagation();conversationView.finish();return;}
      const active=document.activeElement;
      if(conversationView&&active===panel){const choices=[...panel.querySelectorAll<HTMLButtonElement>(".conversation-choices button:not(:disabled):not([hidden])")],first=choices[0]??panel.querySelector<HTMLButtonElement>("[data-testid=conversation-skip]:not([hidden])");if(["e","E","Enter"," "].includes(e.key)){e.preventDefault();e.stopImmediatePropagation();first?.click();return;}if(e.key==="ArrowDown"||e.key==="ArrowUp"){e.preventDefault();e.stopImmediatePropagation();(e.key==="ArrowUp"?choices.at(-1)??first:first)?.focus();return;}}
      if(tab==="tools"&&active instanceof HTMLButtonElement&&active.dataset.wheelTool){const next=wheelNext(active.dataset.wheelTool,e.key,ownedTools(snapshot),TOOLS.map(t=>t.id));if(next!==null){e.preventDefault();e.stopImmediatePropagation();wheelFocus=next;paint(false);focusWheel();return;}}
      if(conversationView&&active instanceof HTMLButtonElement&&active.parentElement?.classList.contains("conversation-choices")&&["ArrowLeft","ArrowRight","ArrowUp","ArrowDown","Home","End"].includes(e.key)){
        const buttons=[...panel.querySelectorAll<HTMLButtonElement>(".conversation-choices button:not(:disabled):not([hidden])")],i=buttons.indexOf(active),last=buttons.length-1;
        const next=e.key==="Home"?0:e.key==="End"?last:e.key==="ArrowLeft"?Math.max(i-i%2,i-1):e.key==="ArrowRight"?Math.min(last,i-i%2+1,i+1):Math.max(0,Math.min(last,i+(e.key==="ArrowUp"?-2:2)));
        e.preventDefault();e.stopImmediatePropagation();buttons[next]?.focus();return;
      }
      if(tab==="pockets"&&active instanceof HTMLButtonElement&&active.classList.contains("pocket-slot")){
        const next=pocketNext(Number(active.dataset.slot),e.key);
        if(next!==null){e.preventDefault();e.stopImmediatePropagation();selectedPocket=next;paint(false);focusPocket(next);return;}
      }
      if(e.key.toLowerCase()==="e"&&active instanceof HTMLButtonElement&&panel.contains(active)){e.preventDefault();e.stopImmediatePropagation();if(!e.repeat)active.click();return;}
      if(["ArrowDown","ArrowUp","Home","End"].includes(e.key)){
        const inRecipes=tab==="recipes",stops=panelStops(inRecipes);
        const step=e.key==="ArrowUp"?-1:1,current=stops.indexOf(active as HTMLElement),last=stops.length-1;
        let next=current+step;
        if(e.key==="Home")next=0;
        else if(e.key==="End")next=last;
        else if(inRecipes)next=Math.min(last,Math.max(0,next));
        else next=(next+stops.length)%stops.length;
        e.preventDefault();e.stopImmediatePropagation();stops[next]?.focus();
      }
      if(e.key==="Escape"){e.preventDefault();e.stopImmediatePropagation();shut();}
      if(e.key==="Tab"){
        const stops=panelStops(),current=stops.indexOf(active as HTMLElement),step=e.shiftKey?-1:1;
        const next=current<0?(e.shiftKey?stops.length-1:0):(current+step+stops.length)%stops.length;
        e.preventDefault();e.stopImmediatePropagation();stops[next]?.focus();
      }
      return;
    }
    const target=e.target as HTMLElement;
    if(target.closest("input,textarea,select,[contenteditable=true],[role=dialog]"))return;
    // Returning from the notebook focuses its banner button. E and I still belong to play;
    // Enter keeps the native button action, and other panels keep their own shortcuts.
    const button=target.closest("button");if(button&&((!element.contains(button)&&button!==phone)||e.key==="Enter"))return;
    if(e.key.toLowerCase()==="p"&&!e.repeat){e.preventDefault();e.stopImmediatePropagation();open("phone");}
    else if(e.key.toLowerCase()==="i"){e.preventDefault();e.stopImmediatePropagation();open("pockets");}
    else if(e.key.toLowerCase()==="o"&&!e.repeat){e.preventDefault();e.stopImmediatePropagation();open("tools");}
    else if((e.key.toLowerCase()==="e"||e.key==="Enter")&&!e.repeat){e.preventDefault();e.stopImmediatePropagation();ports.action?.();}
  };
  window.addEventListener("keydown",keys,true);
  const isolate = bindSceneIsolation(element),isolatePhone=bindSceneIsolation(phone);
  const toolbar=root.querySelector<HTMLElement>("[data-testid=chrome-toolbar]");
  const placeBanner=()=>{
    if(toolbar)hud.style.top=`${Math.ceil(toolbar.getBoundingClientRect().bottom)+8}px`;
    topBoundary=Math.ceil(Math.max(element.getBoundingClientRect().bottom,phone.getBoundingClientRect().bottom))+12;
    panel.style.setProperty("--village-panel-top",`${topBoundary}px`);placeConversation();
  };
  const resizeObserver=new ResizeObserver(placeBanner);if(toolbar)resizeObserver.observe(toolbar);resizeObserver.observe(element);resizeObserver.observe(phone);window.addEventListener("resize",placeBanner);placeBanner();
  let promptKey="";
  let previousNuggets=store.snapshot.nuggets;
  let dateStamp="";
  return {element,journey,
    render(doc: Readonly<SceneDocument>, live: boolean) {
      element.hidden = !live || doc.floor !== "town" || !doc.objects.some(o => o.villager);
      hud.hidden=phone.hidden=element.hidden;
      if(document.querySelector("dialog[open]"))return;
      if (element.hidden) {phoneMenu();shoulder();menuPad(false);if(!panel.hidden)shut();prompt.hidden=true;return;}
      if(phoneMenu()&&ports.exploring?.()){if(panel.hidden)open("phone");else if(tab==="phone")shut();else if(phoneOrigin)open("phone");}
      if(shoulder()&&ports.exploring?.()){if(panel.hidden)open("tools");else if(tab==="tools")shut();}
      const direction=menuPad(!panel.hidden);if(direction)(document.activeElement??document.body).dispatchEvent(new KeyboardEvent("keydown",{key:direction,bubbles:true,cancelable:true}));
      if(!panel.hidden&&tab==="pockets")pocketView?.refresh();
      const s=snapshot,now=new Date();
      const fixedHour=s.realTime?undefined:ports.hour?.();
      const minute=fixedHour===undefined?now.getHours()*60+now.getMinutes():Math.floor(fixedHour*60)%1440;
      const stamp=`${s.day}:${s.realTime}:${minute}`;
      if(stamp!==dateStamp){dateStamp=stamp;date.textContent=dayFormat.format(new Date(`${s.day}T12:00:00`))+" · "+(s.realTime?timeFormat.format(now):`${String(Math.floor(minute/60)).padStart(2,"0")}:${String(minute%60).padStart(2,"0")}`);}
      if(nuggets.textContent!==`${s.nuggets} pépites`)nuggets.textContent = `${s.nuggets} pépites`;
      if(s.nuggets!==previousNuggets){if(!matchMedia("(prefers-reduced-motion: reduce)").matches)nuggets.animate?.([{transform:"scale(1)"},{transform:"scale(1.08)"},{transform:"scale(1)"}],{duration:180});previousNuggets=s.nuggets;}
      if(unsaved.hidden!==store.available)unsaved.hidden=store.available;
      const unsavedText=store.elsewhere?"Modifié dans un autre onglet":"Non sauvegardé";if(unsaved.textContent!==unsavedText)unsaved.textContent=unsavedText;
      element.dataset.day = s.day;
    },
    target(label:string|null,x=0,y=0,tool?:string){prompt.hidden=!label;const key=`${label??""}:${tool??""}`;if(key!==promptKey){promptKey=key;const caption=el("span",undefined,label??""),image=tool?itemPortrait(tool):null;prompt.replaceChildren(...(image?[image,caption]:[caption]));}prompt.style.left=`${x}px`;prompt.style.top=`${y}px`;},
    isOpen:()=>!panel.hidden,
    isNotebook:()=>tab==="herbarium"||tab==="frost",
    notebook:(walk:"praline"|"frost"="praline")=>open(walk==="frost"?"frost":"herbarium"),
    /** The Bonbonthèque open on one of its rooms, as the museum's keeper shows it. */
    collection:(which:typeof room=room)=>{room=which;open("collection");},
    /** Only successful first discoveries reach here; fossils keep their secret until assessed. */
    discovery(items:readonly string[],done?:()=>void){discoveries=[...new Set(items)].filter(id=>!!critter(id));if(!discoveries.length){done?.();return;}afterDiscoveries=done;open("catch");panel.setAttribute("aria-label",`Première découverte · ${critter(discoveries[0]!)!.name}`);},
    show(title:string,text:string,choices:VillageChoice[],leaf?:PralineLeafId,crystal?:FrostPattern){custom={title,text,choices,leaf,crystal};open("custom");},
    /** `voice` follows the line as it writes itself, for the speaker's babble. */
    talk(title:string,text:string,choices:VillageChoice[],voice?:(from:number,to:number)=>void){phoneOrigin=false;custom={title,text,choices,conversation:true,voice};open("custom");},
    anchor(x?:number,y?:number){anchorX=x;anchorY=y;placeConversation();},
    close(){
      if(panel.hidden)return false;
      if(tab==="catch"){
        // PlayInput also calls close when the window blurs or the document becomes hidden.
        if(!document.hidden&&document.hasFocus())nextDiscovery();
      }else shut();
      return true;
    },
    dispose() {clearConversation();panelLayout.disconnect();resizeObserver.disconnect();window.removeEventListener("resize",placeBanner);restoreInert();stopSound();unsubscribe();window.removeEventListener("keydown",keys,true);stopPanel();isolate();isolatePhone();journey?.dispose();hud.remove();panel.remove();prompt.remove();store.flush();},
  };
}
