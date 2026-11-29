import {PlazaJelly} from "../graphics/plaza-jelly.ts";
import {VillageCamp} from "../graphics/village-camp.ts";
import {LandscapeTiles} from "../graphics/landscape-tiles.ts";
import {SummerMarker} from "../graphics/summer-marker.ts";
import {VillageWorks} from "../graphics/village-works.ts";
import {VillageAddress} from "../graphics/village-address.ts";
import {type Scene} from "three/webgpu";
import {FLOWERS} from "#sim/garden.ts";
import {VillageAmbience} from "../services/village-ambience.ts";
import {VillagePickups} from "../graphics/village-pickups.ts";
import {PralineLeaves} from "../graphics/praline-leaf.ts";
import {FrostWalk} from "../graphics/frost-walk.ts";
import {VillageActivities} from "../graphics/village-activities.ts";
import {VillageBugs} from "../graphics/village-bugs.ts";
import {VillageOrchard} from "../graphics/village-orchard.ts";
import {VillageGarden} from "../graphics/village-garden.ts";
import {VillageEvents} from "../graphics/village-events.ts";
export function createVillageGraphics(scene:Scene){
  const villagePickups=new VillagePickups();scene.add(villagePickups.group);
  const pralineLeaves=new PralineLeaves();scene.add(pralineLeaves.group);
  const frostWalk=new FrostWalk();scene.add(frostWalk.group);
  const villageActivities=new VillageActivities();scene.add(villageActivities.group);
  const villageBugs=new VillageBugs();scene.add(villageBugs.group);
  const villageOrchard=new VillageOrchard();scene.add(villageOrchard.group);
  const villageGarden=new VillageGarden(FLOWERS.species.map(s=>s.id));scene.add(villageGarden.group);
  const villageEvents=new VillageEvents();scene.add(villageEvents.group);const villageAmbience=new VillageAmbience();
  const landscape=new LandscapeTiles();scene.add(landscape.group);
  const summer=new SummerMarker();scene.add(summer.group);
  const works=new VillageWorks();scene.add(works.group);
  const addressGraphics=new VillageAddress();scene.add(addressGraphics.group);
  const camp=new VillageCamp();scene.add(camp.group);
  const jelly=new PlazaJelly();scene.add(jelly.mesh);
  return {jelly,camp,landscape,summer,works,addressGraphics,villagePickups,pralineLeaves,frostWalk,villageActivities,villageBugs,villageOrchard,villageGarden,villageEvents,villageAmbience};
}

