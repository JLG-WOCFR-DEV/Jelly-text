// Plan 019, lot 2: the content files decode against their schemas and agree with each other and with the code.
import * as Schema from "effect/Schema";
import {Critters, Flowers, Items, Museum, Recipes, Villagers} from "#content/schema.ts";
import {CRITTER_DEFS, FLOWER_DEFS, ITEM_DEFS, MUSEUM_DEF, RECIPE_DEFS, VILLAGER_CONTENT, VILLAGER_DEFS} from "#content/index.ts";
import {KIND_PLACES} from "#sim/critters.ts";
import {DECOR_IDS} from "#sim/catalogue.ts";
import {VILLAGERS,VILLAGER_IDS} from "#sim/residents.ts";
import {dayEvents} from "#sim/events.ts";
import {LINES,nextLine} from "#sim/lines.ts";
import {initialVillage} from "#sim/store.ts";
import {MASCOT_SHAPES} from "../src/sdf/mascot-shapes.ts";
import {FLAVOR_ORDER} from "../src/flavors.ts";
import {TOWN} from "../src/physics/town-layout.ts";

let assertions=0;
function assert(value: unknown, message: string) {assertions++; if(!value)throw new Error(message);}
const decodes=(schema: Schema.Top, value: unknown, file: string)=>{
  try {Schema.decodeUnknownSync(schema as never,{onExcessProperty:"error"})(value);} catch (error) {throw new Error(`${file} : ${(error as Error).message}`);}
  assert(true,file);
};
decodes(Items,ITEM_DEFS,"items.json");
decodes(Recipes,RECIPE_DEFS,"recipes.json");
decodes(Villagers,VILLAGER_CONTENT,"villagers.json");
decodes(Critters,CRITTER_DEFS,"critters.json");
decodes(Museum,MUSEUM_DEF,"museum.json");
decodes(Flowers,FLOWER_DEFS,"flowers.json");

const ID=/^[a-z][a-z0-9-]*$/, PRICE=(n: unknown)=>Number.isInteger(n)&&(n as number)>0;
const items=new Map(ITEM_DEFS.map(i=>[i.id,i]));
assert(items.size===ITEM_DEFS.length,"items.json : identifiants en double");
for(const i of ITEM_DEFS){
  assert(ID.test(i.id),`objet ${i.id} : identifiant invalide`);
  assert(i.name.trim()&&i.description.trim(),`objet ${i.id} : nom ou description vide`);
  assert(i.color===undefined||/^#[0-9a-f]{6}$/.test(i.color),`objet ${i.id} : couleur ${i.color}`);
  assert(i.sell===undefined||PRICE(i.sell),`objet ${i.id} : prix de vente ${i.sell}`);
  assert(i.buy===undefined||PRICE(i.buy),`objet ${i.id} : prix d'achat ${i.buy}`);
  assert(i.decor===undefined||i.decor.size>0&&i.decor.size<=1.5,`objet ${i.id} : taille ${i.decor?.size}`);
  assert(i.buy===undefined||i.decor,`objet ${i.id} : la boutique ne vend que des meubles`);
}
assert(ITEM_DEFS.filter(i=>i.decor).map(i=>i.id).join()===DECOR_IDS.join(),"les meubles de items.json et DECOR_IDS diffèrent");

for(const [id,ingredients] of Object.entries(RECIPE_DEFS)){
  assert(items.has(id),`recette ${id} : objet inconnu`);
  assert(Object.keys(ingredients).length>0,`recette ${id} : aucun ingrédient`);
  for(const [item,n] of Object.entries(ingredients))assert(items.has(item)&&Number.isInteger(n)&&n>0&&n<=10,`recette ${id} : ${n} × ${item}`);
}
for(const id of DECOR_IDS)assert(RECIPE_DEFS[id],`meuble ${id} : pas de recette d'atelier`);

const shapes=new Set<string>(MASCOT_SHAPES.map(s=>s.id)), flavors=new Set<string>(FLAVOR_ORDER), houses=new Set(TOWN.buildings.filter(b=>b.kind==="house").map(b=>b.id));
assert(VILLAGER_DEFS.map(v=>v.id).join()===VILLAGER_IDS.join(),"villagers.json et VILLAGER_IDS diffèrent");
// Eight houses for ten residents until the tiled island (phase 2): the town hall lodges the newcomers.
const homed=VILLAGER_DEFS.filter(v=>v.house!=="hall");
assert(new Set(homed.map(v=>v.house)).size===homed.length,"deux habitants partagent une maison");
assert(VILLAGER_DEFS.length-homed.length<=2,"la mairie n'héberge que deux nouveaux venus");
assert(new Set(VILLAGER_DEFS.map(v=>`${v.shape}:${v.flavor}`)).size===VILLAGER_DEFS.length,"deux habitants ont la même forme et le même parfum");
assert(new Set(VILLAGER_DEFS.map(v=>v.personality)).size>=8,"moins de huit types de personnalité");
for(const v of VILLAGER_DEFS){
  assert(shapes.has(v.shape),`${v.id} : forme ${v.shape} inconnue du moteur`);
  assert(flavors.has(v.flavor),`${v.id} : parfum ${v.flavor} inconnu`);
  assert(houses.has(v.house)||v.house==="hall",`${v.id} : maison ${v.house} absente du plan de ville`);
  assert(items.has(v.likes)||CRITTER_DEFS.some(c=>c.id===v.likes),`${v.id} : aime ${v.likes}, objet ou créature inconnus`);
  assert(v.lines.length===80,`${v.id} : 80 répliques`);
}
assert(new Set(VILLAGER_DEFS.flatMap(v=>v.lines)).size===800,"800 répliques distinctes");

// Exhaust the pool of each resident across the clock boundaries, seasons, weather and friendship threshold.
const hours=[[0,"night"],[4.99,"night"],[5,"morning"],[11.99,"morning"],[12,"afternoon"],
  [17.99,"afternoon"],[18,"evening"],[20.99,"evening"],[21,"night"],[23.99,"night"]] as const;
const seasons=[[1,"frost"],[4,"strawberry"],[7,"lemon"],[10,"praline"]] as const;
for(const [month,season] of seasons)for(const weather of ["dry","rain"] as const){
  const dates=Array.from({length:28},(_,i)=>new Date(2026,month-1,i+1,12));
  const date=dates.find(date=>dayEvents(initialVillage(date).day).rain===(weather==="rain"));
  assert(date,`jour témoin ${season}, ${weather}`);
  for(const [hour,period] of hours)for(const hearts of [2,3])for(const resident of VILLAGERS){
    const save=initialVillage(date!);
    save.friendship[resident.id]=hearts;
    const {lines}=VILLAGER_CONTENT.find(v=>v.id===resident.id)!;
    const expected=new Set([...lines.everyday,...lines.hour[period],...lines.season[season],...lines.weather[weather],...(hearts===3?lines.friends:[])]);
    const legacyObservations={hour,event:"fête inventée",recent:"trouvaille absente",wet:true,chimera:true};
    const spoken=Array.from({length:expected.size},()=>nextLine(save,resident.id,legacyObservations));
    assert(spoken.every(line=>expected.has(line))&&new Set(spoken).size===expected.size,
      `${resident.id}, ${season}, ${weather}, ${hour} h, ${hearts} cœurs : pool éligible sans répétition`);
    assert(nextLine(save,resident.id,{hour})===spoken[0],`${resident.id} : boucle déterministe`);
    assert(LINES[resident.id].length===80&&spoken.every(line=>LINES[resident.id].includes(line)),
      `${resident.id} : totalité du catalogue exposée au babil`);
  }
}

// Creatures share the pockets with items: their ids must never collide.
const critterIds=new Set(CRITTER_DEFS.map(c=>c.id));
assert(critterIds.size===CRITTER_DEFS.length,"critters.json : identifiants en double");
for(const c of CRITTER_DEFS){
  assert(ID.test(c.id)&&!items.has(c.id),`créature ${c.id} : identifiant invalide ou déjà pris par un objet`);
  assert(c.name.trim()&&c.description.trim(),`créature ${c.id} : nom ou description vide`);
  assert(KIND_PLACES[c.kind].includes(c.place),`créature ${c.id} : lieu ${c.place} interdit aux ${c.kind}`);
  assert(Number.isInteger(c.rarity)&&c.rarity>=1&&c.rarity<=5,`créature ${c.id} : rareté ${c.rarity}`);
  assert(PRICE(c.sell),`créature ${c.id} : prix ${c.sell}`);
  assert((c.kind==="fish")===(c.shadow!==undefined)&&(c.shadow===undefined||Number.isInteger(c.shadow)&&c.shadow>=1&&c.shadow<=6),`créature ${c.id} : ombre ${c.shadow}`);
  assert(c.months===undefined||c.months.length>0&&c.months.length<12&&c.months.every(n=>Number.isInteger(n)&&n>=1&&n<=12)&&new Set(c.months).size===c.months.length,`créature ${c.id} : mois`);
  assert(c.hours===undefined||c.hours.length>0&&c.hours.every(([a,b])=>Number.isInteger(a)&&Number.isInteger(b)&&a>=0&&a<24&&b>=0&&b<=24&&a!==b),`créature ${c.id} : heures`);
  assert(c.kind!=="fossil"||!c.months&&!c.hours,`fossile ${c.id} : un fossile se déterre toute l'année`);
  assert(c.pose===undefined||c.kind==="bug",`créature ${c.id} : seuls les insectes ont une pose`);
}

// The museum: one room per exhibited family, a known building, and lines that name what they promise.
assert(MUSEUM_DEF.rooms.map(r=>r.kind).join()==="fish,bug,fossil","museum.json : une salle par famille, poissons, insectes puis fossiles");
assert(TOWN.buildings.some(b=>b.id===MUSEUM_DEF.building),`museum.json : bâtiment ${MUSEUM_DEF.building} inconnu`);
assert(MUSEUM_DEF.curator.trim()&&MUSEUM_DEF.greeting.length>0&&MUSEUM_DEF.nothing.trim(),"museum.json : conservateur, accueil ou réponse vide");
assert(MUSEUM_DEF.assessed.includes("{name}")&&MUSEUM_DEF.assessedMany.includes("{names}")&&Object.values(MUSEUM_DEF.thanks).every(t=>t.includes("{name}")),"museum.json : une réplique oublie l'espèce");

// The garden: ids that fit a pocket id, colours that are colours, prices that are prices, crosses between known colours.
for(const sp of FLOWER_DEFS.species)assert(/^[a-z]+$/.test(sp.id)&&sp.name.trim()&&sp.description.trim(),`flowers.json : plante ${sp.id}`);
for(const c of FLOWER_DEFS.colours)assert(/^[a-z]+$/.test(c.id)&&c.name.trim()&&/^#[0-9a-f]{6}$/.test(c.tint)&&PRICE(c.sell)&&(c.buy===undefined||PRICE(c.buy)&&c.buy>c.sell),`flowers.json : couleur ${c.id}`);
assert(new Set(FLOWER_DEFS.species.map(sp=>sp.id)).size===FLOWER_DEFS.species.length&&new Set(FLOWER_DEFS.colours.map(c=>c.id)).size===FLOWER_DEFS.colours.length,"flowers.json : identifiants en double");
for(const x of FLOWER_DEFS.crosses)assert([...x.parents,x.child].every(id=>FLOWER_DEFS.colours.some(c=>c.id===id))&&Number.isInteger(x.chance)&&x.chance>0&&x.chance<=100,`flowers.json : croisement ${x.parents.join(" + ")}`);
assert(items.has("watering-can")&&"watering-can" in RECIPE_DEFS,"l'arrosoir du jardin est un objet et une recette");

console.log(`verify-content: ${assertions} assertions passed`);
