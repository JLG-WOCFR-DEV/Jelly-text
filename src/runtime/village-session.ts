// Plan 019: the village played on the island — finds, walks, activities, shops, residents, mail and furniture.
// The runtime owns the engine and the frame; this session owns the save and what the player does with it.
import { Vector3, type PerspectiveCamera, type Scene } from "three/webgpu";
import type { VillageStore } from "#save/store.ts";
import type { VillageState } from "#sim/store.ts";
import { villageHour, hash as hashVillage } from "#sim/clock.ts";
import {
  dailyPickups,
  fallenCotton,
  collect,
  countItem,
  itemName,
  takeItem,
  dryPoint,
  ITEMS,
  type Pickup,
  type ItemId,
} from "#sim/items.ts";
import {
  PRALINE_LEAVES,
  observeLeaf,
  gatherLeaf,
  pralineWalkAvailable,
  herbariumComplete,
  herbariumHint,
  leafComment,
  serveHerbariumTea,
  receiveHerbariumGift,
  isPralineLeafId,
  type PralineLeafId,
  type TeaFlavor,
  villageSeason,
} from "#sim/herbarium.ts";
import { HERBARIUM_TEA, type HerbariumLeaf } from "#world/herbarium-placement.ts";
import {
  FROST_SITES,
  frostWalkAvailable,
  observeFrost,
  frostRitual,
  receiveFrostGift,
  frostHint,
  isFrostSite,
  type FrostSiteId,
  type FrostRitual,
} from "#sim/frost.ts";
import { outsideResidents, residentBudget } from "#sim/schedule.ts";
import { VILLAGERS, type VillagerId } from "#sim/residents.ts";
import { nextLine, talk, acceptRequest, offer, dailyRequests, dailyMail } from "#sim/lines.ts";
import { shopStock, sellPrice, sell, buy, itemOfDay } from "#sim/economy.ts";
import { claimReward } from "#sim/rewards.ts";
import { RECIPES, craft, decorBase, decorId, decorTurn, type DecorBaseId, type DecorItemId } from "#sim/catalogue.ts";
import { placement, PLACEMENT_STEP } from "#world/placement.ts";
import { FurnishingLedger } from "#sim/furnishing.ts";
import {
  shakeTree,
  castLine,
  caughtShadow,
  fishingPhase,
  reelIn,
  catchBug,
  caughtBug,
  digFossil,
  dugFossil,
  digTreasure,
  type Fishing,
} from "#sim/activities.ts";
import { critter, unassessedFossil } from "#sim/critters.ts";
import {
  MUSEUM,
  MUSEUM_ROOMS,
  assessFossils,
  assessmentLine,
  donatable,
  donate,
  donationLine,
  exhibitOf,
} from "#sim/museum.ts";
import { habitats } from "#world/habitats.ts";
import { townIsland } from "#world/island.ts";
import { CAST_REACH, fishShadows, shadowLength, shadowName, swimAt } from "#world/shadows.ts";
import { NET_REACH, bugAt, islandBugs } from "#world/bugs.ts";
import { DIG_REACH, beachShells, fossilDigs } from "#world/finds.ts";
import { PLANT_REACH, gardenTiles, plotAt, plotCenter } from "#world/garden.ts";
import { TOOLS, chooseDeed, heldTool, holdTool, ownedTools, toolLeft } from "#sim/tools.ts";
import {
  FLOWERS,
  WATERING_CAN,
  buyPlant,
  plant,
  plantOf,
  plantPrice,
  plantStock,
  plantTint,
  stageOf,
  tendGarden,
  uproot,
  water,
  wateredToday,
} from "#sim/garden.ts";
import { FRUIT_PLURAL, ROCK_REACH, SHAKE_REACH, fallenFruit, fruitTrees, islandRocks } from "#world/harvest.ts";
import {
  ROCK_HITS,
  bearsFruit,
  goldenRock,
  rockHits,
  shakeFruitTree,
  shakenToday,
  strikeRock,
  type RockYield,
} from "#sim/orchard.ts";
import { dayEvents, eventLabel, rainEnabled } from "#sim/events.ts";
import { furnitureOf, sameFurniture } from "#sim/furniture.ts";
import { VillageDriver } from "./village-driver.ts";
import { HerbariumPlacementClient } from "../services/herbarium-placement-client.ts";
import { VillageAmbience } from "../services/village-ambience.ts";
import { VillagePickups } from "../graphics/village-pickups.ts";
import { PralineLeaves } from "../graphics/praline-leaf.ts";
import { FrostWalk } from "../graphics/frost-walk.ts";
import { VillageActivities } from "../graphics/village-activities.ts";
import { VillageBugs } from "../graphics/village-bugs.ts";
import { VillageOrchard } from "../graphics/village-orchard.ts";
import { VillageGarden } from "../graphics/village-garden.ts";
import { VillageEvents } from "../graphics/village-events.ts";
import { sceneWaters } from "../physics/scene-waters.ts";
import { worldBend } from "../graphics/world-bend.ts";
import { TOWN, TOWN_SCALE } from "../physics/town-layout.ts";
import { mountVillage } from "../ui/village.ts";
import { withFurniture } from "../app/scene.ts";
import type { TownLand } from "../graphics/town-land.ts";
import type { PropMeshes } from "../graphics/props.ts";
import type { MoodTracker } from "../graphics/mascot-mood.ts";
import type { EngineHost } from "../engines/host.ts";
import type { PlayInput } from "../input.ts";
import type { JellyApp, SceneDocument } from "../app/index.ts";
import type { RuntimeUi } from "../ui/runtime-ui.ts";
import type { JellyCueKind, JellyVoice } from "../jelly-sound.ts";
import { babbler, characterTimbre } from "../jelly-sound.ts";
import type { createExplorerSession } from "./explorer-session.ts";

/** The village's own meshes, added to the scene where the runtime builds it. */
export function createVillageGraphics(scene: Scene) {
  const villagePickups = new VillagePickups();
  scene.add(villagePickups.group);
  const pralineLeaves = new PralineLeaves();
  scene.add(pralineLeaves.group);
  const frostWalk = new FrostWalk();
  scene.add(frostWalk.group);
  const villageActivities = new VillageActivities();
  scene.add(villageActivities.group);
  const villageBugs = new VillageBugs();
  scene.add(villageBugs.group);
  const villageOrchard = new VillageOrchard();
  scene.add(villageOrchard.group);
  const villageGarden = new VillageGarden(FLOWERS.species.map((s) => s.id));
  scene.add(villageGarden.group);
  const villageEvents = new VillageEvents();
  scene.add(villageEvents.group);
  const villageAmbience = new VillageAmbience();
  return {
    villagePickups,
    pralineLeaves,
    frostWalk,
    villageActivities,
    villageBugs,
    villageOrchard,
    villageGarden,
    villageEvents,
    villageAmbience,
  };
}

/** Plan 019, phase 2: the island's furniture lives in the save. A save from before adopts the draft's furniture once. */
export function withSavedFurniture(store: VillageStore, doc: SceneDocument): SceneDocument {
  if (doc.floor !== "town" || !doc.objects.some((o) => o.villager)) return doc;
  const world = store.snapshot.world;
  if (world) return withFurniture(doc, world.furniture);
  store.change((s) => {
    s.world = { version: 1, furniture: furnitureOf(doc.objects) };
  });
  return doc;
}

export type VillageSessionPorts = {
  store: VillageStore;
  initial: Readonly<SceneDocument>;
  graphics: ReturnType<typeof createVillageGraphics>;
  host: Pick<EngineHost, "hybrid" | "physicalId" | "objectId">;
  input: Pick<PlayInput, "mode" | "controls" | "grab" | "setMode">;
  explorer: Pick<ReturnType<typeof createExplorerSession>, "mascotBody" | "objectId" | "leave" | "keys">;
  camera: PerspectiveCamera;
  canvas: HTMLCanvasElement;
  town: TownLand;
  props: Pick<PropMeshes, "preview">;
  moods: Pick<MoodTracker, "stimulate">;
  app: () => JellyApp;
  ui: () => RuntimeUi | null;
  document: () => Readonly<SceneDocument>;
  /** Live play, outside clips, exports and video capture. */
  live: () => boolean;
  paused: () => boolean;
  hidden: () => boolean;
  time: () => number;
  reduced: () => boolean;
  eco: () => boolean;
  ring: (id: number, kind: JellyCueKind) => void;
  /** True when the sound really started. */
  play: (cue: Parameters<JellyVoice["play"]>[0]) => boolean;
  /** A resident greets the player as they pass. */
  welcome: (id: number) => void;
  /** The game hands the player mascot back once furnishing ends. */
  ensureExplore: () => void;
};

/** Owns the village save and everything the player can do with it on the island. */
export function createVillageSession(ports: VillageSessionPorts) {
  const { store, host, input, explorer, camera, canvas, town, props, moods, ring, ensureExplore } = ports;
  const {
    villagePickups,
    pralineLeaves,
    frostWalk,
    villageActivities,
    villageBugs,
    villageOrchard,
    villageGarden,
    villageEvents,
    villageAmbience,
  } = ports.graphics;
  const { document: doc, live, paused, time, reduced, ui, app } = ports;
  let snapshot: VillageState = store.snapshot;
  /** True while a save file replaces the village: what changes then is not something the player did. */
  let importing = false;
  /** Tools wear out: say so when one is nearly spent, and when one breaks. An imported save is not a use and says nothing. */
  const toolNews = (before: VillageState, after: VillageState): string => {
    if (importing || before.day !== after.day) return "";
    for (const { id, durability } of TOOLS) {
      const name = itemName(id);
      // A break is one more broken tool, one fewer in the pockets, from a tool that was at its last use.
      if (
        (after.tools.broken[id] ?? 0) === (before.tools.broken[id] ?? 0) + 1 &&
        countItem(after, id) === countItem(before, id) - 1 &&
        (before.tools.wear[id] ?? 0) === durability - 1
      )
        return countItem(after, id)
          ? `Crac ! ${name} : hors d’usage. Il t’en reste dans tes poches.`
          : `Crac ! ${name} : hors d’usage. L’atelier de la halle sait en refabriquer.`;
      const left = toolLeft(after, id);
      if (
        left === toolLeft(before, id) - 1 &&
        countItem(after, id) === countItem(before, id) &&
        (left === 5 || left === 1)
      )
        return left === 1 ? `${name} : plus qu’un seul usage.` : `${name} : plus que cinq usages.`;
    }
    return "";
  };
  const stopSnapshot = store.subscribe(() => {
    const before = snapshot;
    snapshot = store.snapshot;
    const news = toolNews(before, snapshot);
    // Queued after the action's own announcement, which follows the change in the same task; the announcer spaces them.
    if (news) queueMicrotask(() => ui()?.announce(news));
  });
  let villageUi: ReturnType<typeof mountVillage> | null = null;
  let villageSuspended = false;
  let pickupStamp = "",
    pickupCache: Pickup[] = [],
    shellCache: Pickup[] = [],
    loosePickups: Pickup[] = [],
    dropSequence = 0,
    pickupDay = "",
    cottonStamp = "",
    cottonCache: Pickup[] = [],
    fruitStamp = "",
    fruitCache: Pickup[] = [],
    pickupProps = "";
  let pickupDocument: Readonly<SceneDocument> | null = null;
  let conversationId: string | null = null;
  let recentlyFound: string | undefined;
  const herbariumPlacement = new HerbariumPlacementClient();
  let herbariumDocument: Readonly<SceneDocument> | null = null;
  const herbariumGround = () => {
    if (!pralineWalkAvailable(snapshot)) return [];
    if (herbariumDocument !== doc()) {
      herbariumDocument = doc();
      herbariumPlacement.update(doc());
    }
    return herbariumPlacement.leaves.filter((p): p is HerbariumLeaf => isPralineLeafId(p.id));
  };
  const frostPlacement = new HerbariumPlacementClient(undefined, "frost");
  let frostDocument: Readonly<SceneDocument> | null = null;
  const frostGround = () => {
    if (!frostWalkAvailable(snapshot)) return [];
    if (frostDocument !== doc()) {
      frostDocument = doc();
      frostPlacement.update(doc());
    }
    return frostPlacement.leaves;
  };
  const openFrostWindow = (id: FrostSiteId) => {
    const site = FROST_SITES.find((p) => p.id === id)!;
    store.change((s) => {
      observeFrost(s, id);
    });
    store.flush();
    villageUi?.show(
      site.name,
      `${site.detail}\nLe cristal reste sur sa fenêtre. Son dessin et la date sont conservés dans le carnet.`,
      [
        { label: "Comparer dans le carnet", testid: "frost-open-notebook", run: () => villageUi?.notebook("frost") },
        {
          label: "Continuer la promenade",
          run: () => {
            villageUi?.close();
          },
        },
      ],
      undefined,
      site.pattern,
    );
    ui()?.announce(`${site.name}. ${site.detail}`);
  };
  const openFrostRitual = (message = "") => {
    const f = snapshot.frost;
    villageUi?.show(
      "La pause du givre",
      `${message || "La même étoile brille sur les deux fenêtres. Tu as trouvé le chemin de notre pause d'hiver."}\n${f.ritual ? `Ta première pause date du ${f.ritual.day}. Tu peux reprendre un cacao ou allumer la lanterne, sans nouvelle récompense.` : "Choisis un cacao chaud ou allume la petite lanterne. Cette pause est offerte, sans place nécessaire dans les poches."}`,
      [
        ...(
          [
            { kind: "cocoa", label: "Boire un cacao chaud" },
            { kind: "light", label: "Allumer la petite lanterne" },
          ] as const
        ).map((r) => ({
          label: r.label,
          testid: `frost-ritual-${r.kind}`,
          run: () => {
            store.change((s) => {
              frostRitual(s, r.kind as FrostRitual);
            });
            store.flush();
            openFrostRitual(
              r.kind === "cocoa"
                ? "Tu réchauffes tes mains autour du cacao. Une petite lanterne garde l'étoile de cette promenade."
                : "La lanterne s'allume doucement. Son étoile de sucre ressemble aux deux fenêtres.",
            );
          },
        })),
        ...(f.ritual && !f.souvenir
          ? [
              {
                label: "Recevoir la lanterne givrée",
                item: "frostlantern",
                testid: "frost-receive-gift",
                run: () => {
                  try {
                    store.change((s) => {
                      receiveFrostGift(s);
                    });
                    store.flush();
                    openFrostRitual(
                      snapshot.pending.some((p) => p.item === "frostlantern")
                        ? "Ta lanterne givrée t'attend au courrier. Libère une case dans tes poches pour la récupérer."
                        : "La lanterne givrée est dans tes poches. Tu peux l'installer et l'exposer.",
                    );
                  } catch (e) {
                    openFrostRitual(e instanceof Error ? e.message : "La lanterne reste disponible ici.");
                  }
                },
              },
            ]
          : []),
        { label: "Ouvrir la page de cristaux", run: () => villageUi?.notebook("frost") },
        {
          label: "Continuer la promenade",
          run: () => {
            villageUi?.close();
          },
        },
      ],
    );
  };
  /** Fishing, or taking the rod where a fish waits (plan 020, C3): the tea room gives way to both. */
  const fishes = (activity: { verb: string; leads?: string } | null): boolean =>
    activity?.verb === "Pêcher" || activity?.leads === "Pêcher";
  const frostTarget = () => {
    if (
      !inVillage() ||
      !live() ||
      paused() ||
      fishing ||
      input.mode !== "explore" ||
      villageUi?.isOpen() ||
      !frostWalkAvailable(snapshot)
    )
      return null;
    const player = explorer.mascotBody();
    if (!player) return null;
    const point = frostGround()
      .filter((p) => Math.hypot(player.px - p.x, player.pz - p.z) < 0.09)
      .sort((a, b) => Math.hypot(player.px - a.x, player.pz - a.z) - Math.hypot(player.px - b.x, player.pz - b.z))[0];
    const ritual =
      !!snapshot.frost.matched && Math.hypot(player.px - HERBARIUM_TEA.x, player.pz - HERBARIUM_TEA.z) < 0.14;
    const candidate = ritual
      ? {
          ...HERBARIUM_TEA,
          ritual: true,
          verb: "Se réchauffer",
          label: "La pause du givre · salon de thé",
          run: () => openFrostRitual(),
        }
      : point && isFrostSite(point.id)
        ? {
            ...point,
            ritual: false,
            verb: "Observer le givre",
            label: `Observer · ${FROST_SITES.find((s) => s.id === point.id)!.name}`,
            run: () => openFrostWindow(point.id as FrostSiteId),
          }
        : null;
    if (!candidate) return null;
    const resident = residentTarget(),
      mailbox = mailboxTarget(),
      business = businessTarget(),
      activity = activityTarget();
    const prior = resident
      ? { x: resident.body!.px, z: resident.body!.pz }
      : mailbox
        ? { x: mailbox.position[0], z: mailbox.position[2] }
        : (business ?? activity);
    if (
      prior &&
      Math.hypot(player.px - prior.x, player.pz - prior.z) + 0.003 <
        Math.hypot(player.px - candidate.x, player.pz - candidate.z)
    )
      return null;
    if (ritual && fishes(activity)) return null;
    return candidate;
  };
  const openHerbariumLeaf = (id: PralineLeafId, message = "") => {
    if (!live() || !inVillage() || !pralineWalkAvailable(snapshot)) return;
    const leaf = PRALINE_LEAVES.find((l) => l.id === id)!;
    if (!snapshot.herbarium.observations[id]) {
      store.change((s) => {
        observeLeaf(s, id);
      });
      store.flush();
      ui()?.announce(`${leaf.name} observée. Une nervure est ajoutée au carnet.`);
    }
    villageUi?.show(
      leaf.name,
      `${leaf.detail}\n${leafComment(snapshot.day, id)}\n${message || "Cette observation reste dans ton carnet, même si tu laisses la feuille ici."}`,
      [
        {
          label: snapshot.herbarium.gathered.includes(id)
            ? "Spécimen déjà ramassé"
            : "Ramasser ce spécimen (facultatif)",
          testid: "herbarium-gather",
          disabled: snapshot.herbarium.gathered.includes(id),
          run: () => {
            let ok = false;
            store.change((s) => {
              ok = gatherLeaf(s, id);
            });
            store.flush();
            const line = ok
              ? "La feuille de biscuit est dans tes poches."
              : "Tes poches sont pleines. L'observation est déjà conservée dans le carnet.";
            ui()?.announce(line);
            openHerbariumLeaf(id, line);
          },
        },
        { label: "Comparer dans le carnet", testid: "herbarium-open-notebook", run: () => villageUi?.notebook() },
        {
          label: "Continuer la promenade",
          run: () => {
            villageUi?.close();
          },
        },
      ],
      id,
    );
  };
  const openHerbariumTea = (message = "") => {
    if (!live() || !inVillage() || !pralineWalkAvailable(snapshot)) return;
    const h = snapshot.herbarium,
      complete = herbariumComplete(h);
    const text = complete
      ? `${message || "Les nervures réunies dessinent la tasse de notre enseigne. Bienvenue pour un goûter de découverte !"}\n${h.tea ? `Ton premier goûter, le ${h.tea.day}, était au ${h.tea.flavor === "cocoa" ? "cacao" : "parfum de noisette"}.` : "Choisis ton parfum. Le goûter est offert, et ne prend aucune place dans tes poches."}${h.souvenir ? "\nTon cachet de feuille garde le souvenir de cette promenade." : ""}`
      : `Le salon de thé sent le praliné. Trois feuilles de biscuit cachent notre signe.\n${herbariumHint(snapshot)}`;
    const flavors = complete
      ? (
          [
            { id: "hazelnut", name: "à la noisette" },
            { id: "cocoa", name: "au cacao" },
          ] as const
        ).map((f) => ({
          label: `${h.tea ? "Reprendre" : "Prendre"} un goûter ${f.name}`,
          testid: `herbarium-tea-${f.id}`,
          run: () => {
            store.change((s) => {
              serveHerbariumTea(s, f.id as TeaFlavor);
            });
            store.flush();
            const line = `Tu savoures un goûter ${f.name}. Une petite pause après les découvertes.`;
            ui()?.announce(line);
            openHerbariumTea(line);
          },
        }))
      : [];
    villageUi?.show("Le goûter de praliné", text, [
      ...flavors,
      ...(h.tea && !h.souvenir
        ? [
            {
              label: "Recevoir le cachet de feuille",
              testid: "herbarium-receive-gift",
              item: "leafstamp",
              run: () => {
                try {
                  store.change((s) => {
                    receiveHerbariumGift(s);
                  });
                  store.flush();
                  const line = snapshot.pending.some((p) => p.item === "leafstamp")
                    ? "Ton cachet de feuille t'attend dans le courrier. Libère une case pour le récupérer."
                    : "Ton cachet de feuille est dans tes poches. Tu peux l'installer dans le village.";
                  ui()?.announce(line);
                  openHerbariumTea(line);
                } catch (error) {
                  openHerbariumTea(error instanceof Error ? error.message : "Le cadeau reste disponible ici.");
                }
              },
            },
          ]
        : []),
      { label: "Ouvrir le carnet", run: () => villageUi?.notebook() },
      {
        label: "Continuer la promenade",
        run: () => {
          villageUi?.close();
        },
      },
    ]);
  };
  const herbariumTarget = () => {
    if (
      !inVillage() ||
      !live() ||
      paused() ||
      fishing ||
      input.mode !== "explore" ||
      villageUi?.isOpen() ||
      !pralineWalkAvailable(snapshot)
    )
      return null;
    const player = explorer.mascotBody();
    if (!player) return null;
    const tea = Math.hypot(player.px - HERBARIUM_TEA.x, player.pz - HERBARIUM_TEA.z) < 0.14;
    const leaf = herbariumGround()
      .filter((p) => Math.hypot(player.px - p.x, player.pz - p.z) < 0.09)
      .sort((a, b) => Math.hypot(player.px - a.x, player.pz - a.z) - Math.hypot(player.px - b.x, player.pz - b.z))[0];
    const candidate =
      tea && herbariumComplete(snapshot.herbarium)
        ? {
            ...HERBARIUM_TEA,
            verb: "Goûter",
            label: "Le goûter de praliné · salon de thé",
            run: () => openHerbariumTea(),
          }
        : leaf
          ? {
              ...leaf,
              verb: "Observer",
              label: `Observer · ${PRALINE_LEAVES.find((l) => l.id === leaf.id)!.name}`,
              run: () => openHerbariumLeaf(leaf.id),
            }
          : null;
    if (!candidate) return null;
    const resident = residentTarget(),
      mailbox = mailboxTarget(),
      business = businessTarget(),
      activity = activityTarget();
    const prior = resident
      ? { x: resident.body!.px, z: resident.body!.pz }
      : mailbox
        ? { x: mailbox.position[0], z: mailbox.position[2] }
        : (business ?? activity);
    // A nearby discovery must not cover a closer villager, tool or counter.
    if (
      prior &&
      Math.hypot(player.px - prior.x, player.pz - prior.z) + 0.003 <
        Math.hypot(player.px - candidate.x, player.pz - candidate.z)
    )
      return null;
    // The river is beside the tea room: facing water with a rod still means fishing.
    if (candidate.verb === "Goûter" && fishes(activity)) return null;
    return candidate;
  };
  const walkTarget = () => {
    const frost = frostTarget(),
      praline = herbariumTarget();
    if (frost?.ritual && praline?.verb === "Goûter")
      return {
        ...frost,
        verb: "Choisir une pause",
        label: "Les promenades du salon de thé",
        run: () =>
          villageUi?.show("Les promenades du salon", "Deux promenades conduisent à ce salon. Choisis ta pause.", [
            { label: "Le goûter de praliné", testid: "walk-choose-praline", run: () => openHerbariumTea() },
            { label: "La pause du givre", testid: "walk-choose-frost", run: () => openFrostRitual() },
          ]),
      };
    if (!frost) return praline;
    if (!praline) return frost;
    if (!frost.ritual && praline.verb === "Observer" && Math.hypot(frost.x - praline.x, frost.z - praline.z) < 0.02)
      return {
        ...frost,
        verb: "Observer la façade",
        label: "Deux découvertes à observer",
        run: () =>
          villageUi?.show(
            "Deux découvertes",
            "Une feuille de biscuit et un cristal de fenêtre se trouvent près d'ici. Que veux-tu observer ?",
            [
              { label: "La feuille de praliné", testid: "walk-choose-praline", run: praline.run },
              { label: "Le cristal de givre", testid: "walk-choose-frost", run: frost.run },
            ],
          ),
      };
    const p = explorer.mascotBody()!;
    return Math.hypot(p.px - frost.x, p.pz - frost.z) <= Math.hypot(p.px - praline.x, p.pz - praline.z)
      ? frost
      : praline;
  };
  let fishing: (Fishing & { x: number; y: number; z: number; fx: number; fz: number }) | null = null,
    fishCue = "";
  /** The hour's bugs not yet netted today, where they are now (still under reduced motion). */
  const liveBugs = (s: Readonly<VillageState>, hour: number, still: boolean) =>
    islandBugs(habitats(townIsland()), s.day, hour)
      .filter((b) => !caughtBug(s, b.id))
      .map((b) => ({ b, ...bugAt(b, still ? 0 : time()) }));
  /** The hour's shadows not yet reeled in today, where they swim now (still under reduced motion). */
  const swimmingShadows = (s: Readonly<VillageState>, hour: number, still: boolean) =>
    fishShadows(habitats(townIsland()), s.day, hour)
      .filter((f) => !caughtShadow(s, f.id))
      .map((f) => ({ f, ...swimAt(f, still ? 0 : time()) }));
  /** A mascot stands about 1.5 cm above its ground; a plateau is 9 cm higher. Below a cliff, nothing on top is in reach. */
  const HEIGHT_REACH = 0.05;
  /** `leads` is the deed a tool is taken for: taking the rod at the water counts as fishing for whoever must give way to it. */
  type Deed = { verb: string; label: string; x: number; z: number; run: () => void; leads?: string; tool?: string };
  /** The gesture the mascot plays with the tool in hand: which one, and when it started. */
  let gesture: { tool: string; start: number; count: number } | null = null;
  /** A deed done with a tool: the tool swings, and the gel gives under the effort. */
  const swing = (tool: string): void => {
    gesture = { tool, start: time(), count: (gesture?.count ?? 0) + 1 };
    const body = explorer.mascotBody();
    if (body && !reduced()) body.squashV -= 0.9;
  };
  const withSwing = (tool: string, deed: Deed | null): Deed | null =>
    deed
      ? {
          ...deed,
          tool,
          run: () => {
            swing(tool);
            deed.run();
          },
        }
      : null;
  const activityTarget = (): Deed | null => {
    if (!inVillage() || !live() || paused() || input.mode !== "explore" || villageUi?.isOpen()) return null;
    const player = explorer.mascotBody();
    if (!player) return null;
    const s = snapshot,
      hour = villageHour(doc().light.hour, s.realTime, true, new Date()) ?? 15;
    // Putting the rod away lets the line go.
    if (fishing && heldTool(s) !== "rod") fishing = null;
    if (fishing)
      return withSwing("rod", {
        verb: fishingPhase(fishing, time(), s.lessReflex) === "bite" ? "Ferrer" : "Pêcher",
        label: fishingPhase(fishing, time(), s.lessReflex) === "bite" ? "Plouf ! E pour ferrer" : "Le bouchon attend…",
        x: fishing.x,
        z: fishing.z,
        run: () => {
          let ok = false;
          const bite = fishingPhase(fishing!, time(), s.lessReflex) === "bite";
          store.change((s) => {
            ok = reelIn(s, fishing!, time());
          });
          ui()?.announce(
            ok
              ? `Prise réussie : ${itemName(fishing!.item)} !`
              : bite
                ? "Tes poches sont pleines : la prise est repartie."
                : "La prise est repartie. Tu peux réessayer.",
          );
          fishing = null;
        },
      })!;
    const deeds: { tool: string | null; find: () => Deed | null }[] = [
      // Bugs come before the tree: one resting on a trunk is netted, not shaken off.
      {
        tool: "net",
        find: () => {
          const bug = liveBugs(s, hour, reduced())
            .map((o) => ({ ...o, d: Math.hypot(o.x - player.px, o.z - player.pz) }))
            .filter((o) => o.d < NET_REACH && Math.abs(o.y - player.py) < 0.12)
            .sort((a, b) => a.d - b.d)[0];
          return bug
            ? {
                verb: "Attraper",
                label: `Attraper · insecte ${bug.b.pose === "flying" ? "en vol" : "posé"}`,
                x: bug.x,
                z: bug.z,
                run: () => {
                  let ok = false;
                  store.change((s) => {
                    ok = catchBug(s, bug.b);
                  });
                  ui()?.announce(ok ? `Attrapé : ${itemName(bug.b.catch)} !` : "Tes poches sont pleines.");
                },
              }
            : null;
        },
      },
      {
        tool: null,
        find: () => {
          const tree = TOWN.trees
            .map((t, i) => ({ i, x: t[0] * TOWN_SCALE, z: t[1] * TOWN_SCALE }))
            .find((t) => !s.daily[`tree:${t.i}`] && Math.hypot(player.px - t.x, player.pz - t.z) < 0.12);
          return tree
            ? {
                verb: "Secouer",
                label: "Secouer l’arbre",
                ...tree,
                run: () => {
                  let count = 0;
                  store.change((s) => {
                    count = shakeTree(s, tree.i);
                  });
                  if (!reduced()) town.shakeCanopy(tree.i, time());
                  ui()?.announce(
                    `${count} boule${count > 1 ? "s" : ""} de barbe à papa tombée${count > 1 ? "s" : ""}.`,
                  );
                },
              }
            : null;
        },
      },
      // An island tree bears three fruits, again three days after a shake.
      {
        tool: null,
        find: () => {
          const fruit = fruitTrees(townIsland())
            .map((t) => ({ t, d: Math.hypot(player.px - t.x, player.pz - t.z) }))
            .filter((o) => o.d < SHAKE_REACH && Math.abs(o.t.ground - player.py) < HEIGHT_REACH)
            .sort((a, b) => a.d - b.d)[0]?.t;
          return fruit
            ? {
                verb: "Secouer",
                label: bearsFruit(s, fruit.id) ? `Secouer l’arbre · ${FRUIT_PLURAL[fruit.fruit]}` : "Secouer l’arbre",
                x: fruit.x,
                z: fruit.z,
                run: () => {
                  let ok = false;
                  store.change((s) => {
                    ok = shakeFruitTree(s, fruit.id);
                  });
                  ui()?.announce(
                    ok
                      ? `Trois ${FRUIT_PLURAL[fruit.fruit]} sont tombées.`
                      : "Plus un fruit : ils repoussent en trois jours.",
                  );
                },
              }
            : null;
        },
      },
      {
        tool: "shovel",
        find: () => {
          groundPickups();
          const treasure = pickupCache[hashVillage(s.day) % Math.max(1, pickupCache.length)];
          return treasure && !s.daily.treasure && Math.hypot(treasure.x - player.px, treasure.z - player.pz) < 0.08
            ? {
                verb: "Déterrer",
                label: "Déterrer le trésor",
                x: treasure.x,
                z: treasure.z,
                run: () => {
                  let ok = false;
                  store.change((s) => {
                    ok = digTreasure(s);
                  });
                  ui()?.announce(ok ? "Trésor praliné déterré." : "Tes poches sont pleines.");
                },
              }
            : null;
        },
      },
      // The nearest plant of the garden: watered once a day with the can in hand, dug up with the shovel.
      {
        tool: WATERING_CAN,
        find: () => {
          const island = townIsland(),
            grown = Object.keys(s.garden.plots)
              .map((key) => ({ key, ...plotCenter(island, key) }))
              .map((o) => ({ ...o, d: Math.hypot(o.x - player.px, o.z - player.pz) }))
              .filter((o) => o.d < PLANT_REACH && Math.abs(o.y - player.py) < HEIGHT_REACH)
              .sort((a, b) => a.d - b.d)[0];
          return grown && !wateredToday(s, grown.key)
            ? {
                verb: "Arroser",
                label: `Arroser · ${itemName(s.garden.plots[grown.key]!.plant).toLocaleLowerCase("fr")}`,
                x: grown.x,
                z: grown.z,
                run: () => {
                  let ok = false;
                  store.change((s) => {
                    ok = water(s, grown.key);
                  });
                  ui()?.announce(
                    ok
                      ? "Arrosée. Une voisine en fleur de la même plante, et un petit peut naître cette nuit."
                      : "Elle a déjà bu aujourd’hui.",
                  );
                },
              }
            : null;
        },
      },
      {
        tool: "shovel",
        find: () => {
          const island = townIsland(),
            grown = Object.keys(s.garden.plots)
              .map((key) => ({ key, ...plotCenter(island, key) }))
              .map((o) => ({ ...o, d: Math.hypot(o.x - player.px, o.z - player.pz) }))
              .filter((o) => o.d < PLANT_REACH && Math.abs(o.y - player.py) < HEIGHT_REACH)
              .sort((a, b) => a.d - b.d)[0];
          return grown
            ? {
                verb: "Déterrer",
                label: `Déterrer · ${itemName(s.garden.plots[grown.key]!.plant).toLocaleLowerCase("fr")}`,
                x: grown.x,
                z: grown.z,
                run: () => {
                  let ok = false;
                  store.change((s) => {
                    ok = uproot(s, grown.key);
                  });
                  ui()?.announce(
                    ok
                      ? "La plante est dans tes poches, prête à être replantée."
                      : "Tes poches sont pleines : la plante reste en terre.",
                  );
                },
              }
            : null;
        },
      },
      {
        tool: "shovel",
        find: () => {
          const dig = fossilDigs(habitats(townIsland()), s.day)
            .filter((d) => !dugFossil(s, d.id))
            .map((d) => ({ d, r: Math.hypot(d.x - player.px, d.z - player.pz) }))
            .filter((o) => o.r < DIG_REACH && Math.abs(o.d.y - player.py) < HEIGHT_REACH)
            .sort((a, b) => a.r - b.r)[0]?.d;
          return dig
            ? {
                verb: "Déterrer",
                label: "Déterrer · fissure dans l’herbe",
                x: dig.x,
                z: dig.z,
                run: () => {
                  let ok = false;
                  store.change((s) => {
                    ok = digFossil(s, dig);
                  });
                  ui()?.announce(
                    ok
                      ? `Fossile déterré ! ${MUSEUM.curator} l’expertisera à la Bonbonthèque.`
                      : "Tes poches sont pleines : le fossile reste enterré.",
                  );
                },
              }
            : null;
        },
      },
      // The island's gumdrops are its rocks: three strikes a day, and one golden rock pays in pépites.
      {
        tool: "shovel",
        find: () => {
          const rocks = islandRocks(townIsland()),
            golden = goldenRock(s.day, rocks.length);
          const rock = rocks
            .map((r, n) => ({ r, n, d: Math.hypot(player.px - r.x, player.pz - r.z) - r.radius }))
            .filter((o) => o.d < ROCK_REACH && Math.abs(o.r.ground - player.py) < HEIGHT_REACH)
            .sort((a, b) => a.d - b.d)[0];
          return rock
            ? {
                verb: "Frapper",
                label: rockHits(s, rock.r.id) < ROCK_HITS ? "Frapper le rocher" : "Rocher épuisé pour aujourd’hui",
                x: rock.r.x,
                z: rock.r.z,
                run: () => {
                  let got: RockYield | null = null;
                  const spent = rockHits(snapshot, rock.r.id) >= ROCK_HITS;
                  store.change((s) => {
                    got = strikeRock(s, rock.r.id, rock.n === golden);
                  });
                  const g = got as RockYield | null;
                  ui()?.announce(
                    g
                      ? "nuggets" in g
                        ? `Le rocher doré donne ${g.nuggets} pépites !`
                        : `Un éclat : ${itemName(g.item)}.`
                      : spent
                        ? "Ce rocher a tout donné aujourd’hui."
                        : "Tes poches sont pleines.",
                  );
                },
              }
            : null;
        },
      },
      {
        tool: "rod",
        find: () => {
          if (!dryPoint(doc(), player.px, player.pz, 0.005)) return null;
          // The nearest shadow ahead, within a line's reach from the bank.
          const ahead = swimmingShadows(s, hour, reduced())
            .map((o) => ({ ...o, d: Math.hypot(o.x - player.px, o.z - player.pz) }))
            .filter(
              (o) =>
                o.d > 0.025 &&
                o.d < CAST_REACH &&
                Math.sin(player.yaw) * (o.x - player.px) + Math.cos(player.yaw) * (o.z - player.pz) > o.d * 0.25,
            )
            .sort((a, b) => a.d - b.d)[0];
          return ahead
            ? {
                verb: "Pêcher",
                label: `Pêcher · ${shadowName(ahead.f.size).toLocaleLowerCase("fr")}`,
                x: ahead.x,
                z: ahead.z,
                run: () => {
                  const attempt = s.daily.fishing ?? 0,
                    reach = sceneWaters(doc()).find(
                      (w) =>
                        w.kind === "reach" && ahead.x >= w.x0 && ahead.x <= w.x1 && ahead.z >= w.z0 && ahead.z <= w.z1,
                    ),
                    fx = reach?.kind === "reach" ? reach.fx : 0,
                    fz = reach?.kind === "reach" ? reach.fz : 0,
                    flow = Math.max(0.001, Math.hypot(fx, fz));
                  fishing = {
                    ...castLine(s.day, attempt, time(), ahead.f),
                    x: ahead.x,
                    y: ahead.f.y + 0.004,
                    z: ahead.z,
                    fx: fx / flow,
                    fz: fz / flow,
                  };
                  store.change((s) => {
                    s.daily.fishing = attempt + 1;
                  });
                  ui()?.announce("Attends le plouf pour ferrer.");
                },
              }
            : null;
        },
      },
    ];
    // What the tool in hand does here, then what bare hands do, then the tool this place calls for (sim/tools.ts).
    const chosen = chooseDeed(
      s,
      deeds.map((d) => ({ tool: d.tool, find: () => (d.tool === null ? d.find() : withSwing(d.tool, d.find())) })),
    );
    if (!chosen) return null;
    if (chosen.take === null) return chosen.deed;
    const tool = chosen.take,
      name = itemName(tool);
    return {
      verb: "Prendre",
      leads: chosen.deed.verb,
      tool,
      label: `Prendre · ${name.toLocaleLowerCase("fr")}`,
      x: chosen.deed.x,
      z: chosen.deed.z,
      run: () => {
        store.change((s) => {
          holdTool(s, tool);
        });
        ui()?.announce(`${name} en main.`);
      },
    };
  };
  const furnishingLedger = new FurnishingLedger(ports.initial);
  let furnishing: { id: DecorItemId; x: number; z: number } | null = null;
  const stopFurnishing = () => {
    furnishing = null;
    props.preview(null);
    input.controls.enabled = true;
    ensureExplore();
  };
  const finishExplore = async () => {
    if (input.mode === "explore") {
      explorer.leave();
      ui()?.setToolMode("move");
      input.setMode("move");
    }
    for (let n = 0; n < 60; n++) {
      await app().whenIdle();
      if (!app().getState().presentation.transaction) return;
      await new Promise<void>((r) => requestAnimationFrame(() => r()));
    }
    throw Error("Termine le geste avant d’aménager.");
  };
  const paintFurnishing = () => {
    if (!furnishing) return;
    const p = placement(doc(), furnishing.id, furnishing.x, furnishing.z);
    props.preview(furnishing.id, p.position, !p.reason);
    const shift = (x: number, z: number) => {
      if (furnishing) {
        furnishing.x += x * PLACEMENT_STEP;
        furnishing.z += z * PLACEMENT_STEP;
        paintFurnishing();
      }
    };
    villageUi?.show(
      "Aménager",
      `${itemName(decorBase(furnishing.id))} · quart de tour ${decorTurn(furnishing.id) + 1}\n${p.reason ?? "Cet endroit est libre."}\nFlèches : grille de 5 cm · R : tourner · Entrée : poser · Échap : annuler`,
      [
        { label: "Vers le fond", run: () => shift(0, -1) },
        { label: "Vers la gauche", run: () => shift(-1, 0) },
        { label: "Vers la droite", run: () => shift(1, 0) },
        { label: "Vers le devant", run: () => shift(0, 1) },
        {
          label: "Tourner",
          run: () => {
            if (furnishing) {
              furnishing.id = decorId(decorBase(furnishing.id), decorTurn(furnishing.id) + 1);
              paintFurnishing();
            }
          },
        },
        { label: "Poser ici", disabled: !!p.reason, run: poseFurnishing },
        {
          label: "Annuler la pose",
          run: () => {
            stopFurnishing();
            villageUi?.close();
          },
        },
      ],
    );
  };
  const poseFurnishing = async () => {
    if (!furnishing) return;
    const current = furnishing,
      p = placement(doc(), current.id, current.x, current.z);
    if (p.reason) {
      ui()?.announce(p.reason);
      return;
    }
    const result = await app().dispatch({ type: "addBlob", decorItem: current.id, position: p.position });
    if (result.ok) {
      stopFurnishing();
      villageUi?.close();
      ui()?.announce(`Objet installé : ${itemName(decorBase(current.id))}. Tu peux annuler la pose.`);
    } else ui()?.announce(result.message);
  };
  const startFurnishing = async (id: DecorBaseId) => {
    if (!live() || !inVillage() || !countItem(snapshot, id)) return;
    const player = explorer.mascotBody();
    villageUi?.close();
    await finishExplore();
    let best = { x: player?.px ?? 0, z: (player?.pz ?? 0) + 0.12 };
    // Search in stable distance order around the player's proposed position, anywhere on the island.
    const candidates = [],
      cx = Math.round(best.x / PLACEMENT_STEP),
      cz = Math.round(best.z / PLACEMENT_STEP);
    for (let i = -8; i <= 8; i++)
      for (let j = -8; j <= 8; j++) {
        const x = (cx + i) * PLACEMENT_STEP,
          z = (cz + j) * PLACEMENT_STEP;
        if (!placement(doc(), id, x, z).reason) candidates.push({ x, z, d: Math.hypot(x - best.x, z - best.z) });
      }
    candidates.sort((a, b) => a.d - b.d);
    best = candidates[0] ?? best;
    furnishing = { id, ...best };
    input.controls.enabled = false;
    paintFurnishing();
  };
  const rangeFurnishing = async (id: string) => {
    villageUi?.close();
    await finishExplore();
    await app().dispatch({ type: "select", ids: [id] });
    const result = await app().dispatch({ type: "deleteSelection" });
    ui()?.announce(result.ok ? "Objet rangé. Si les poches sont pleines, il attend dans le courrier." : result.message);
    ensureExplore();
  };
  const openWorkshop = () => {
    const s = snapshot;
    villageUi?.show(
      "Atelier de la halle",
      "Choisis une recette connue. Les ingrédients manquants restent indiqués.",
      s.recipes
        .filter((id) => RECIPES[id])
        .map((id) => ({
          label: `Fabriquer · ${itemName(id)} — ${Object.entries(RECIPES[id]!)
            .map(([item, n]) => `${itemName(item)} ${countItem(s, item)}/${n}`)
            .join(", ")}`,
          disabled: Object.entries(RECIPES[id]!).some(([item, n]) => countItem(s, item) < n),
          run: () => {
            let ok = false;
            store.change((s) => {
              ok = craft(s, id);
            });
            ui()?.announce(
              ok ? `Fabrication terminée : ${itemName(id)}.` : "Libère une case dans tes poches avant de fabriquer.",
            );
            openWorkshop();
          },
        })),
    );
  };
  const openCounter = () => {
    const s = snapshot;
    villageUi?.show(
      "Comptoir de la pâtisserie",
      `Aujourd’hui : ${itemName(itemOfDay(s.day))}, +20 %. Choisis une pile à vendre.`,
      s.pockets
        .map((p, i) => ({ p, i }))
        .filter(({ p }) => sellPrice(s.day, p.item) > 0)
        .map(({ p, i }) => ({
          label: `${itemName(p.item)} × ${p.quantity} · ${sellPrice(s.day, p.item) * p.quantity} pépites`,
          run: () =>
            villageUi?.show(
              "Vendre cette pile ?",
              `${p.quantity} ${itemName(p.item).toLocaleLowerCase("fr")} contre ${sellPrice(s.day, p.item) * p.quantity} pépites.`,
              [
                {
                  label: "Confirmer la vente",
                  run: () => {
                    let earned = 0;
                    store.change((s) => {
                      if (s.pockets[i]?.item === p.item && s.pockets[i]?.quantity === p.quantity) earned = sell(s, i);
                    });
                    ui()?.announce(`${earned} pépites reçues.`);
                    openCounter();
                  },
                },
                { label: "Garder mes trouvailles", run: openCounter },
              ],
            ),
        })),
    );
  };
  const openShop = () => {
    const s = snapshot;
    const purchase = (id: string) => {
      let accepted = false;
      store.change((s) => {
        accepted = buy(s, id);
      });
      ui()?.announce(
        accepted ? "Ton achat est dans tes poches." : "Il manque des pépites ou une place dans tes poches.",
      );
      openShop();
    };
    const plants = plantStock(s.day).map((id) => ({
      item: id,
      label: `Plant · ${itemName(id)} · ${plantPrice(id)} pépites`,
      testid: `shop-plant-${id.replaceAll(":", "-")}`,
      disabled: s.nuggets < plantPrice(id),
      run: () => {
        let ok = false;
        store.change((s) => {
          ok = buyPlant(s, id);
        });
        ui()?.announce(
          ok
            ? "Ton plant est dans tes poches. Pose-le sur l’herbe de l’île pour le planter."
            : "Il manque des pépites ou une place dans tes poches.",
        );
        openShop();
      },
    }));
    villageUi?.show("Boutique de la boulangerie", `Tu as ${s.nuggets} pépites. Le choix change chaque matin à 5 h.`, [
      ...shopStock(s.day).map((p) => ({
        item: p.id.replace("recipe-", ""),
        label: `${p.recipe ? "Recette · " + itemName(p.id.replace("recipe-", "")) : itemName(p.id)} · ${p.price} pépites`,
        disabled:
          s.nuggets < p.price ||
          !!s.daily[`bought:${p.id}`] ||
          (!!p.recipe && s.recipes.includes(p.id.replace("recipe-", ""))),
        run: () => {
          if (p.price > 500)
            villageUi?.show("Confirmer cet achat ?", `${itemName(p.id)} coûte ${p.price} pépites.`, [
              { label: "Acheter", run: () => purchase(p.id) },
              { label: "Revenir à la boutique", run: openShop },
            ]);
          else purchase(p.id);
        },
      })),
      ...plants,
    ]);
  };
  /** The Bonbonthèque-museum's counter: its keeper assesses fossils, takes one specimen of each species and shows the rooms. */
  const openMuseum = (line = MUSEUM.greeting[hashVillage(`${snapshot.day}:museum`) % MUSEUM.greeting.length]!) => {
    const s = snapshot,
      fossils = s.pockets.filter((p) => unassessedFossil(p.item)).reduce((n, p) => n + p.quantity, 0),
      gifts = donatable(s);
    const room = (item: string) => MUSEUM_ROOMS.find((r) => r.kind === exhibitOf(item))!.name;
    villageUi?.show(`Bonbonthèque · ${MUSEUM.curator}`, fossils || gifts.length ? line : `${line}\n${MUSEUM.nothing}`, [
      ...(fossils
        ? [
            {
              label: `Faire expertiser ${fossils === 1 ? "un fossile" : `${fossils} fossiles`}`,
              testid: "museum-assess",
              run: () => {
                let named: string[] = [];
                store.change((s) => {
                  named = assessFossils(s);
                });
                const said = assessmentLine(named);
                ui()?.announce(said);
                openMuseum(said);
              },
            },
          ]
        : []),
      ...(gifts.length
        ? [
            {
              label: `Faire un don · ${gifts.length === 1 ? "une espèce nouvelle" : `${gifts.length} espèces nouvelles`}`,
              testid: "museum-donate",
              run: () =>
                villageUi?.show(
                  `Faire un don à ${MUSEUM.curator}`,
                  "Une seule pièce de chaque espèce rejoint sa salle.",
                  gifts
                    .map((item) => ({
                      label: `${itemName(item)} · ${room(item)}`,
                      testid: `museum-give-${item}`,
                      run: () => {
                        let ok = false;
                        store.change((s) => {
                          ok = donate(s, item);
                        });
                        if (!ok) {
                          openMuseum();
                          return;
                        }
                        const said = donationLine(snapshot, item);
                        ui()?.announce(said);
                        openMuseum(said);
                      },
                    }))
                    .concat([{ label: "Garder mes trouvailles", testid: "museum-keep", run: () => openMuseum() }]),
                ),
            },
          ]
        : []),
      { label: "Visiter les salles", testid: "museum-visit", run: () => villageUi?.collection("fish") },
      {
        label: "Au revoir",
        run: () => {
          villageUi?.close();
        },
      },
    ]);
  };
  const businessTarget = () => {
    if (!inVillage() || !live() || paused() || input.mode !== "explore" || villageUi?.isOpen()) return null;
    const player = explorer.mascotBody();
    if (!player) return null;
    // The nearest counter: the museum's door and the pâtisserie's stand close to each other.
    return (
      [
        { id: "patisserie", verb: "Vendre", label: "Vendre", run: openCounter },
        { id: "bakery", verb: "Acheter", label: "Acheter", run: openShop },
        { id: "hall", verb: "Fabriquer", label: "Fabriquer", run: openWorkshop },
        { id: MUSEUM.building, verb: "Entrer", label: `Entrer · Bonbonthèque`, run: () => openMuseum() },
      ]
        .map((b) => {
          const building = TOWN.buildings.find((t) => t.id === b.id)!;
          return {
            ...b,
            x: (building.x + building.w * 0.3) * TOWN_SCALE,
            z: (building.z + building.d / 2 + 0.04) * TOWN_SCALE,
          };
        })
        .filter((b) => Math.hypot(b.x - player.px, b.z - player.pz) < 0.17)
        .sort(
          (a, b) => Math.hypot(a.x - player.px, a.z - player.pz) - Math.hypot(b.x - player.px, b.z - player.pz),
        )[0] ?? null
    );
  };
  const residentTarget = (whilePocketsOpen = false) => {
    if (!inVillage() || !live() || paused() || input.mode !== "explore" || (!whilePocketsOpen && villageUi?.isOpen()))
      return null;
    const player = explorer.mascotBody();
    if (!player) return null;
    return (
      doc()
        .objects.filter((o) => o.villager && host.physicalId(o.id) !== player.id)
        .map((o) => ({ object: o, body: host.hybrid?.world.bodies.find((b) => b.id === host.physicalId(o.id)) }))
        .filter((p) => p.body && Math.hypot(p.body.px - player.px, p.body.pz - player.pz) <= 0.14)
        .sort(
          (a, b) =>
            Math.hypot(a.body!.px - player.px, a.body!.pz - player.pz) -
            Math.hypot(b.body!.px - player.px, b.body!.pz - player.pz),
        )[0] ?? null
    );
  };
  /** For recettes, since the page opened: syllables asked of the synthesiser, and those it really sounded (it refuses a sound begun less than 35 ms after another). */
  let babbled = 0,
    sounded = 0;
  const speak = (id: VillagerId, text?: string) => {
    const resident = VILLAGERS.find((v) => v.id === id)!;
    conversationId = doc().objects.find((o) => o.villager === id)?.id ?? null;
    const physical = conversationId ? host.physicalId(conversationId) : null,
      body = host.hybrid?.world.bodies.find((b) => b.id === physical),
      player = explorer.mascotBody();
    if (body && player) {
      body.control = { x: 0, z: 0, jump: false, running: false };
      body.yaw = Math.atan2(player.px - body.px, player.pz - body.pz);
      moods.stimulate(body.id, { type: "tickle" });
    }
    if (!text)
      store.change((s) => {
        text = nextLine(s, id, {
          hour: villageHour(doc().light.hour, s.realTime, true, new Date()) ?? 15,
          recent: recentlyFound,
          event: eventLabel(s.day) || undefined,
          chimera: !!host.hybrid?.grafts().length,
          wet: player ? !!host.hybrid?.world.wading(player) : false,
        });
      });
    const s = snapshot,
      request = dailyRequests(s.day).find((r) => r.resident === id);
    const choices = [
      {
        label: "Discuter",
        run: () => {
          store.change((s) => talk(s, id));
          speak(id);
        },
      },
      {
        label: "Offrir…",
        run: () =>
          villageUi?.show(
            `Offrir à ${resident.name}`,
            "Choisis une trouvaille dans tes poches.",
            snapshot.pockets.map((p) => ({
              label: `${itemName(p.item)} · ${p.quantity}`,
              run: () => {
                let result = { ok: false, request: false };
                store.change((s) => {
                  result = offer(s, id, p.item);
                });
                const line = result.ok
                  ? result.request
                    ? "Merci, tu as tout trouvé ! Voici des pépites et une recette."
                    : "Merci pour cette petite attention !"
                  : "Il en manque encore un peu pour ma demande.";
                ui()?.announce(line);
                speak(id, line);
              },
            })),
          ),
      },
    ];
    if (request && !s.requests[id])
      choices.push({
        label: `Accepter : ${request.quantity} ${itemName(request.item).toLocaleLowerCase("fr")}`,
        run: () => {
          store.change((s) => {
            acceptRequest(s, id);
          });
          speak(id, "Prends ton temps. Je serai dans le village.");
        },
      });
    if (id === "dragee" && pralineWalkAvailable(s))
      choices.push({ label: "Un indice pour l'herbier", run: () => speak(id, herbariumHint(snapshot)) });
    if (id === "caramel" && frostWalkAvailable(s))
      choices.push({ label: "Un indice pour le givre", run: () => speak(id, frostHint(snapshot)) });
    choices.push({
      label: "Au revoir",
      run: () => {
        villageUi?.close();
      },
    });
    const progress =
      request && s.requests[id] === 1
        ? `\nDemande : ${countItem(s, request.item)} / ${request.quantity} ${itemName(request.item).toLocaleLowerCase("fr")}.`
        : "";
    if (body) {
      const screen = new Vector3(body.px, body.py + 0.07 - worldBend.drop(body.pz), body.pz).project(camera),
        box = canvas.getBoundingClientRect();
      villageUi?.anchor(box.left + ((screen.x + 1) * box.width) / 2, box.top + ((1 - screen.y) * box.height) / 2);
    }
    // The speaker babbles the line as its bubble writes it: one sound per syllable, in its own voice (plan 020, C5).
    // Nothing sounds when the village's ambience is at zero, nor when the line shows at once (reduced motion, skipped).
    const said = text! + progress,
      babble = babbler(
        characterTimbre(id, resident.personality),
        said,
        () => snapshot.ambience ?? (reduced() ? 0 : 0.05),
        (cue) => {
          if (ports.play(cue)) sounded++;
          babbled++;
          canvas.dataset.babble = `${id}:${babbled}:${Math.round(cue.from)}:${sounded}`;
        },
      );
    const voice = (from: number, to: number): void => {
      babble(from, to);
    };
    villageUi?.talk(
      `${resident.name} · ${"♥".repeat(s.friendship[id])}${"♡".repeat(5 - s.friendship[id])}`,
      said,
      choices,
      voice,
    );
    ui()?.announce(`${resident.name} : ${text}`);
  };
  const readVillageMail = () => {
    store.change((s) => {
      dailyMail(s);
      s.mail.forEach((m) => {
        m.read = true;
      });
    });
    villageUi?.show("Courrier du village", snapshot.mail.map((m) => `${m.day}\n${m.text}`).join("\n\n"), [
      ...snapshot.pending.map((p, i) => ({
        label: `Récupérer ${itemName(p.item)} × ${p.quantity}`,
        run: () => {
          let ok = false;
          store.change((s) => {
            ok = claimReward(s, i);
          });
          ui()?.announce(ok ? "Ton cadeau est dans tes poches." : "Libère une case dans tes poches pour ce cadeau.");
          readVillageMail();
        },
      })),
      {
        label: "Fermer la lettre",
        run: () => {
          villageUi?.close();
        },
      },
    ]);
  };
  const mailboxTarget = () => {
    if (!inVillage() || !live() || paused() || input.mode !== "explore" || villageUi?.isOpen()) return null;
    const player = explorer.mascotBody(),
      box = doc().objects.find((o) => o.id === "village-mailbox");
    return player && box && Math.hypot(player.px - box.position[0], player.pz - box.position[2]) < 0.13 ? box : null;
  };
  const inVillage = () => doc().floor === "town" && doc().objects.some((o) => o.villager);
  const groundPickups = (): Pickup[] => {
    if (pickupDocument !== doc()) {
      pickupDocument = doc();
      pickupProps = JSON.stringify(doc().objects.filter((o) => o.prop));
    }
    const s = snapshot,
      stamp = s.day + pickupProps;
    if (stamp !== pickupStamp) {
      pickupStamp = stamp;
      pickupCache = dailyPickups(s.day, doc());
      shellCache = beachShells(habitats(townIsland()), s.day).filter((p) => dryPoint(doc(), p.x, p.z));
      if (pickupDay !== s.day) {
        pickupDay = s.day;
        loosePickups = [];
      }
    }
    const cottonKey = stamp + TOWN.trees.map((_, i) => s.daily[`tree:${i}`] ?? 0).join();
    if (cottonKey !== cottonStamp) {
      cottonStamp = cottonKey;
      cottonCache = fallenCotton(s.day, doc(), s.daily);
    }
    // The fruits shaken down today lie around their trunks until the day ends.
    const fruitKey = s.day + shakenToday(s).join();
    if (fruitKey !== fruitStamp) {
      fruitStamp = fruitKey;
      const shaken = new Set(shakenToday(s));
      fruitCache = fruitTrees(townIsland())
        .filter((t) => shaken.has(t.id))
        .flatMap((t) => fallenFruit(t, s.day));
    }
    return [...pickupCache, ...shellCache, ...cottonCache, ...fruitCache, ...loosePickups].filter(
      (p) => !s.collected.includes(p.id),
    );
  };
  const pickupTarget = (): Pickup | null => {
    if (!inVillage() || !live() || paused() || input.mode !== "explore" || villageUi?.isOpen()) return null;
    const body = explorer.mascotBody();
    if (!body) return null;
    return (
      groundPickups()
        .filter(
          (p) =>
            Math.hypot(p.x - body.px, p.z - body.pz) <= 0.06 &&
            (p.y === undefined || Math.abs(p.y - body.py) < HEIGHT_REACH),
        )
        .sort((a, b) => Math.hypot(a.x - body.px, a.z - body.pz) - Math.hypot(b.x - body.px, b.z - body.pz))[0] ?? null
    );
  };
  const villageAction = () => {
    const target = pickupTarget();
    if (!target) {
      const herb = walkTarget();
      if (herb) {
        herb.run();
        return;
      }
      const resident = residentTarget();
      if (resident) speak(resident.object.villager!);
      else if (mailboxTarget()) readVillageMail();
      else {
        const business = businessTarget();
        if (business) business.run();
        else activityTarget()?.run();
      }
      return;
    }
    let accepted = false;
    store.change((s) => {
      accepted = collect(s, target);
    });
    const body = explorer.mascotBody();
    if (accepted) {
      recentlyFound = itemName(target.item).toLocaleLowerCase("fr");
      ui()?.announce(`Objet ramassé : ${itemName(target.item)} (${countItem(snapshot, target.item)}).`);
      if (body) ring(body.id, "tap");
    } else {
      ui()?.announce("Tes poches sont pleines.");
      if (body) ring(body.id, "purr");
    }
  };
  const dropVillageItem = (item: string) => {
    if (!inVillage() || !live()) return;
    // A fish or a bug goes back where it came from; shells and fossils are put down like any find.
    const kind = critter(item)?.kind;
    if (kind === "fish" || kind === "bug") {
      const next = takeItem(snapshot.pockets, item);
      if (!next) return;
      store.change((s) => {
        s.pockets = next;
      });
      ui()?.announce(`Relâché : ${itemName(item)}.`);
      return;
    }
    if (plantOf(item)) {
      // A plant put down takes root in the tile of grass under the mascot.
      const body = explorer.mascotBody(),
        island = townIsland(),
        key = body ? plotAt(island, body.px, body.pz) : null;
      const free =
        !!key &&
        gardenTiles(island).has(key) &&
        Math.abs(plotCenter(island, key).y - body!.py) < HEIGHT_REACH &&
        !snapshot.garden.plots[key];
      let ok = false;
      if (key)
        store.change((s) => {
          ok = plant(s, key, item, free);
        });
      ui()?.announce(
        ok
          ? `Planté : ${itemName(item)}. Elle fleurira dans deux jours.`
          : "Rien ne pousse ici : choisis un carré d’herbe libre sur l’île, loin des arbres.",
      );
      return;
    }
    if (!kind && !ITEMS.some((i) => i.id === item) && !unassessedFossil(item)) return;
    const body = explorer.mascotBody();
    if (!body || !dryPoint(doc(), body.px, body.pz)) {
      ui()?.announce("Reviens sur la terre ferme pour poser ta trouvaille.");
      return;
    }
    const next = takeItem(snapshot.pockets, item);
    if (!next) return;
    // The last tool of a kind takes its wear to the ground with it, and finds it again when picked up.
    const wear = countItem(snapshot, item) === 1 ? snapshot.tools.wear[item] : undefined;
    store.change((s) => {
      s.pockets = next;
    });
    loosePickups.push({
      id: `drop-${++dropSequence}`,
      item: item as ItemId,
      x: body.px,
      z: body.pz,
      ...(wear ? { wear } : {}),
    });
    ui()?.announce(`Au sol : ${itemName(item)}.`);
  };
  let villageDriver: VillageDriver | null = null,
    navStamp = "",
    navDocument: Readonly<SceneDocument> | null = null;
  const lastVillageWalk = new Map<number, number>();
  const villageProjection = (doc: Readonly<SceneDocument>): Readonly<SceneDocument> => {
    if (doc.floor !== "town" || !doc.objects.some((o) => o.villager)) return doc;
    // The population follows the chosen quality only: Auto adapting to a load spike must not make residents vanish mid-walk.
    const s = snapshot,
      eco = doc.quality === "eco";
    const hour = villageHour(doc.light.hour, s.realTime, live(), new Date()) ?? 15;
    const wanted = live() && !villageSuspended ? outsideResidents(s.day, hour, eco) : [];
    const controlled = input.mode === "explore" ? explorer.objectId() : null;
    const residents = doc.objects.filter((o) => o.villager),
      first = residents.find((o) => o.id === controlled);
    const admitted = new Set(
      [...(first ? [first] : []), ...residents.filter((o) => o.id !== controlled && wanted.includes(o.villager!))]
        .slice(0, residentBudget(eco))
        .map((o) => o.id),
    );
    return { ...doc, objects: doc.objects.filter((o) => !o.villager || admitted.has(o.id)) };
  };
  /** One run of the village's logic, `seconds` long, at the simulated instant `at` (the clock's, not the frame's). */
  const driveVillage = (seconds: number, at: number = time()) => {
    if (!host.hybrid || !inVillage()) return;
    if (navDocument !== doc()) {
      navDocument = doc();
      const stamp = JSON.stringify(doc().objects.filter((o) => o.prop || o.char !== "blob"));
      if (stamp !== navStamp) {
        villageDriver = null;
        navStamp = stamp;
      }
    }
    const stamp = navStamp;
    if (!villageDriver || stamp !== navStamp) {
      villageDriver = new VillageDriver(doc());
      navStamp = stamp;
    }
    const bodyOf = (id: string) => host.hybrid!.world.bodies.find((b) => host.objectId(b.id) === id) ?? null;
    const grafted = new Set(host.hybrid.grafts().flatMap((g) => [g.id, g.host]));
    if (conversationId) grafted.add(conversationId);
    villageDriver.step(
      doc(),
      bodyOf,
      seconds,
      at,
      snapshot.day,
      live() && !villageUi?.isOpen(),
      input.mode === "explore" ? (explorer.mascotBody()?.id ?? null) : null,
      input.grab?.bodyId ?? null,
      grafted,
    );
    if (live())
      for (const o of doc().objects.filter((o) => o.villager)) {
        const b = bodyOf(o.id);
        if (!b) continue;
        if (b.control && Math.hypot(b.control.x, b.control.z) > 0.1 && at - (lastVillageWalk.get(b.id) ?? -10) > 10) {
          moods.stimulate(b.id, { type: "poke" });
          lastVillageWalk.set(b.id, at);
        }
        const player = explorer.mascotBody(),
          key = `hello:${o.villager}`;
        if (
          player &&
          player.id !== b.id &&
          Math.hypot(player.px - b.px, player.pz - b.pz) < 0.22 &&
          !snapshot.daily[key]
        ) {
          ports.welcome(b.id);
          store.change((s) => {
            s.daily[key] = 1;
          });
        }
      }
  };
  const clockHour = () => villageHour(doc().light.hour, inVillage() && snapshot.realTime, live(), new Date());
  /** Before the light: a new day's rollover and mail, then the open panel. */
  const frame = () => {
    const here = inVillage();
    if (here && live()) store.rollover();
    if (here && live() && !snapshot.mail.some((m) => m.day === snapshot.day)) store.change(dailyMail);
    // The garden catches up the nights since it was last seen: rain waters it, pairs give children.
    if (here && live() && snapshot.garden.day !== snapshot.day) {
      const tiles = gardenTiles(townIsland());
      let births = 0;
      store.change((s) => {
        births = tendGarden(
          s,
          (key) => tiles.has(key),
          (day) => dayEvents(day).rain,
        ).length;
      });
      if (births)
        ui()?.announce(
          births === 1
            ? "Une jeune pousse est née dans ton jardin."
            : `${births} jeunes pousses sont nées dans ton jardin.`,
        );
    }
    villageUi?.render(doc(), live());
  };
  /** After the light: the village's meshes, the canvas's recipe fields and the action target. */
  const show = (hour: ReturnType<typeof villageHour>, still: boolean) => {
    const here = inVillage();
    const villageState = snapshot;
    const events = dayEvents(villageState.day),
      ecoVillage = ports.eco();
    town.setFestival(here && live() && events.festival);
    town.setSeason(villageSeason(villageState.day));
    canvas.dataset.season = town.currentSeason;
    villageEvents.group.visible = here && live();
    villageEvents.update(
      villageState.day,
      time(),
      ecoVillage,
      still,
      host.hybrid?.world.bodies
        .filter((b) => doc().objects.some((o) => o.villager && host.physicalId(o.id) === b.id))
        .map((b) => ({ x: b.px, y: b.py, z: b.pz })) ?? [],
    );
    villageAmbience.update(
      time(),
      hour ?? 15,
      villageState.ambience ?? (still ? 0 : 0.05),
      here && live() && !paused() && !ports.hidden(),
      (cue) => ports.play(cue),
    );
    canvas.dataset.villageEvent = eventLabel(villageState.day);
    canvas.dataset.villageRain = String(here && live() && rainEnabled(villageState.day, ecoVillage, still));
    if (fishing && (!live() || !here || input.mode !== "explore")) fishing = null;
    const phase = fishing ? fishingPhase(fishing, time(), villageState.lessReflex) : "";
    canvas.dataset.villageFishing = phase;
    if (phase !== fishCue) {
      fishCue = phase;
      if (phase === "bite") {
        ui()?.announce("Plouf ! Appuie sur E ou Action.");
        const body = explorer.mascotBody();
        if (body) ring(body.id, "purr");
      }
      if (phase === "escaped") {
        ui()?.announce("La prise est repartie. Tu peux réessayer.");
        fishing = null;
      }
    }
    const treasureMarker = pickupCache[hashVillage(villageState.day) % Math.max(1, pickupCache.length)];
    villageActivities.group.visible = here && live();
    const shadows = here && live() ? swimmingShadows(villageState, hour ?? 15, still) : [];
    canvas.dataset.villageShadows = JSON.stringify(
      shadows.map((o) => ({ id: o.f.id, place: o.f.place, size: o.f.size, x: +o.x.toFixed(4), z: +o.z.toFixed(4) })),
    );
    villageActivities.update(
      fishing
        ? { ...fishing, bite: phase === "bite", age: time() - fishing.start, wait: fishing.bite - fishing.start }
        : null,
      shadows.map((o) => ({
        x: o.x,
        y: o.f.y,
        z: o.z,
        heading: o.heading,
        length: shadowLength(o.f.size),
        hooked: o.f.id === fishing?.shadow,
      })),
      countItem(villageState, "shovel") && !villageState.daily.treasure && treasureMarker
        ? { ...treasureMarker, y: TOWN.base.top * TOWN_SCALE + 0.014 }
        : null,
      time(),
      still,
    );
    // A development-only pose probe; changing the hand now goes through the real wheel in every recette.
    if (import.meta.env?.DEV && canvas.dataset.swingTool !== undefined) {
      delete canvas.dataset.swingTool;
      const tool = heldTool(villageState);
      if (tool) swing(tool);
    }
    // The tool in hand is carried at the mascot's side, and swung when it works (still under reduced motion).
    const hand = here && live() ? heldTool(villageState) : null,
      carrier = hand ? explorer.mascotBody() : null,
      swung = gesture && gesture.tool === hand ? gesture : null;
    villageActivities.held.update(
      hand && carrier
        ? { tool: hand, x: carrier.px, y: carrier.py, z: carrier.pz, yaw: carrier.yaw, radius: carrier.radius }
        : null,
      swung && !still ? time() - swung.start : null,
      !!fishing,
    );
    canvas.dataset.heldTool = hand ?? "";
    canvas.dataset.toolGesture = gesture ? `${gesture.tool}:${gesture.count}` : "";
    canvas.dataset.toolPose = villageActivities.held.pose;
    const digs =
      here && live() && countItem(villageState, "shovel")
        ? fossilDigs(habitats(townIsland()), villageState.day).filter((d) => !dugFossil(villageState, d.id))
        : [];
    villageActivities.setDigs(digs);
    canvas.dataset.villageDigs = JSON.stringify(
      digs.map((d) => ({ id: d.id, x: +d.x.toFixed(4), y: +d.y.toFixed(4), z: +d.z.toFixed(4) })),
    );
    const bugs = here && live() ? liveBugs(villageState, hour ?? 15, still) : [];
    villageBugs.group.visible = here && live();
    villageBugs.update(
      bugs.map((o) => ({
        x: o.x,
        y: o.y,
        z: o.z,
        heading: o.heading,
        species: o.b.catch,
        flying: o.b.pose === "flying",
        phase: o.b.phase,
      })),
      time(),
      still,
    );
    canvas.dataset.villageBugs = JSON.stringify(
      bugs.map((o) => ({
        id: o.b.id,
        place: o.b.place,
        pose: o.b.pose,
        catch: o.b.catch,
        x: +o.x.toFixed(4),
        y: +o.y.toFixed(4),
        z: +o.z.toFixed(4),
      })),
    );
    canvas.dataset.villageFireflies = JSON.stringify(town.fireflies());
    canvas.dataset.villageHour = String(hour ?? "");
    // Fruits hang on the bearing trees; the stamp redraws them only when a tree is shaken or the day turns.
    villageOrchard.group.visible = here && live();
    const orchardTrees = fruitTrees(townIsland());
    villageOrchard.update(villageState.day + JSON.stringify(villageState.orchard.shaken), () =>
      orchardTrees
        .filter((t) => bearsFruit(villageState, t.id))
        .flatMap((t) => t.hanging.map((h) => ({ ...h, fruit: t.fruit }))),
    );
    canvas.dataset.villageOrchard = JSON.stringify(
      orchardTrees.filter((t) => bearsFruit(villageState, t.id)).map((t) => t.id),
    );
    // The garden is redrawn when a plant, a watering or the day changes.
    villageGarden.group.visible = here && live();
    const gardenIsland = townIsland(),
      plots = Object.entries(villageState.garden.plots);
    villageGarden.update(villageState.day + JSON.stringify(villageState.garden.plots), () =>
      plots.map(([key, p]) => ({
        ...plotCenter(gardenIsland, key),
        species: plantOf(p.plant)!.species,
        tint: plantTint(p.plant),
        stage: stageOf(p, villageState.day),
        watered: p.watered === villageState.day,
      })),
    );
    canvas.dataset.villageGarden = JSON.stringify(
      plots.map(([key, p]) => ({
        key,
        plant: p.plant,
        stage: stageOf(p, villageState.day),
        watered: p.watered === villageState.day,
      })),
    );
    villagePickups.group.visible = here && live();
    const pickups = here && live() ? groundPickups() : [];
    villagePickups.update(pickups, time(), still);
    canvas.dataset.villagePickups = String(pickups.length);
    pralineLeaves.group.visible = here && live();
    const leaves = here && live() ? herbariumGround() : [];
    pralineLeaves.update(leaves, villageState.day);
    canvas.dataset.herbariumLeaves = JSON.stringify(leaves);
    canvas.dataset.herbariumPlacement = herbariumPlacement.status;
    const frostActive = here && live() && frostWalkAvailable(villageState),
      frostPoints = frostActive ? frostGround() : [];
    frostWalk.update(frostActive, frostPoints, !!villageState.frost.ritual);
    town.setFrost(frostActive);
    canvas.dataset.frostSites = JSON.stringify(frostPoints);
    canvas.dataset.frostPlacement = frostPlacement.status;
    canvas.dataset.frostActive = String(frostActive);
    const residents = doc().objects.filter((o) => o.villager && host.physicalId(o.id) !== null);
    canvas.dataset.villageOutside = String(residents.length);
    canvas.dataset.simulatedBodies = String(host.hybrid?.world.bodies.length ?? 0);
    canvas.dataset.villagers = JSON.stringify(
      residents.map((o) => {
        const b = host.hybrid!.world.bodies.find((b) => b.id === host.physicalId(o.id))!;
        return { id: o.villager, x: b.px, y: b.py, z: b.pz };
      }),
    );
    const target = pickupTarget(),
      herb = target ? null : walkTarget(),
      resident = target || herb ? null : residentTarget(),
      business = target || herb || resident ? null : businessTarget(),
      activity = target || herb || resident || business ? null : activityTarget();
    const aim = target
      ? {
          x: target.x,
          y: TOWN.base.top * TOWN_SCALE + 0.05,
          z: target.z,
          label: `Ramasser · ${itemName(target.item)}`,
          verb: "Ramasser",
        }
      : herb
        ? { ...herb, y: TOWN.base.top * TOWN_SCALE + 0.05 }
        : resident
          ? {
              x: resident.body!.px,
              y: resident.body!.py + 0.07,
              z: resident.body!.pz,
              label: `Parler · ${VILLAGERS.find((v) => v.id === resident.object.villager)!.name}`,
              verb: "Parler",
            }
          : business
            ? {
                x: business.x,
                y: TOWN.base.top * TOWN_SCALE + 0.08,
                z: business.z,
                label: business.label,
                verb: business.verb,
              }
            : activity
              ? {
                  x: activity.x,
                  y: TOWN.base.top * TOWN_SCALE + 0.07,
                  z: activity.z,
                  label: activity.label,
                  verb: activity.verb,
                }
              : null;
    ui()?.setVillageAction(here ? (aim?.verb ?? (mailboxTarget() ? "Lire" : "Action")) : null);
    const talking =
      conversationId && !villageUi?.isNotebook()
        ? host.hybrid?.world.bodies.find((b) => b.id === host.physicalId(conversationId!))
        : null;
    if (talking) {
      const screen = new Vector3(talking.px, talking.py + 0.07 - worldBend.drop(talking.pz), talking.pz).project(
          camera,
        ),
        box = canvas.getBoundingClientRect();
      villageUi?.anchor(box.left + ((screen.x + 1) * box.width) / 2, box.top + ((1 - screen.y) * box.height) / 2);
    } else villageUi?.anchor();
    if (aim) {
      const screen = new Vector3(aim.x, aim.y - worldBend.drop(aim.z), aim.z).project(camera),
        box = canvas.getBoundingClientRect();
      villageUi?.target(
        aim.label,
        box.left + ((screen.x + 1) * box.width) / 2,
        box.top + ((1 - screen.y) * box.height) / 2,
        activity?.tool,
      );
    } else villageUi?.target(null);
  };
  /**
   * Audit of 28 October, B1: a save file replaces the village and the scene's furniture together. Meanwhile the scene
   * left behind cannot write its furniture back; the new scene starts its own history, so undo cannot bring the old village back.
   * Throws, with the village unchanged, when the file or the scene refuses; resolves whether the save was written.
   */
  const importVillage = async (text: string): Promise<boolean> => {
    if (importing) throw new Error("Un import est déjà en cours.");
    if (furnishing) stopFurnishing();
    const before = store.exportText(),
      running = !app().getState().simulation.paused;
    importing = true;
    try {
      store.importText(text);
      if (inVillage()) {
        const result = await app().dispatch({
          type: "loadScene",
          scene: withSavedFurniture(store, doc()),
          freshHistory: true,
        });
        if (!result.ok) {
          store.importText(before);
          throw new Error(result.message);
        }
        if (running) await app().dispatch({ type: "setPaused", paused: false });
      }
    } finally {
      importing = false;
    }
    await store.flush();
    return store.available;
  };
  const holdVillageTool = (tool: string | null): boolean => {
    let ok = false;
    store.change((s) => {
      ok = holdTool(s, tool);
    });
    return ok;
  };
  /** The named recipient must still be within reach when the selected object is offered. */
  const offerPocket = (item: string, id: string) => {
    const nearby = residentTarget(true);
    if (!nearby || nearby.object.villager !== id) {
      ui()?.announce("Approche ce voisin pour lui offrir cet objet.");
      return;
    }
    const resident = id as VillagerId;
    let result = { ok: false, request: false };
    store.change((s) => {
      result = offer(s, resident, item);
    });
    const line = result.ok
      ? result.request
        ? "Merci, tu as tout trouvé ! Voici des pépites et une recette."
        : "Merci pour cette petite attention !"
      : "Il en manque encore un peu pour ma demande.";
    speak(resident, line);
  };
  const mount = (root: HTMLElement) => {
    villageUi = mountVillage(root, store, {
      importSave: importVillage,
      drop: dropVillageItem,
      hold: (tool) => {
        if (holdVillageTool(tool)) {
          villageUi?.close();
          ui()?.announce(tool ? `${itemName(tool)} en main.` : "Mains vides.");
        }
      },
      recipient: () => {
        const r = residentTarget(true);
        return r ? { id: r.object.villager!, name: VILLAGERS.find((v) => v.id === r.object.villager)!.name } : null;
      },
      offer: offerPocket,
      exploring: () => input.mode === "explore",
      action: villageAction,
      mail: readVillageMail,
      onOpen: () => {
        explorer.keys.clear();
        explorer.keys.enabled = false;
        ui()?.closeHelp();
        ui()?.closeDecor();
      },
      onClose: () => {
        conversationId = null;
        stopFurnishing();
        explorer.keys.enabled = input.mode === "explore";
        explorer.keys.clear();
      },
      install: (id) => {
        void startFurnishing(id);
      },
      installed: () =>
        doc()
          .objects.filter((o) => o.decorItem)
          .map((o) => ({ id: o.id, name: itemName(decorBase(o.decorItem!)) })),
      range: (id) => {
        void rangeFurnishing(id);
      },
      key: (e) => {
        if (!furnishing) return false;
        if (e.key === "Escape") {
          stopFurnishing();
          villageUi?.close();
          return true;
        }
        if (e.key.toLowerCase() === "r") {
          furnishing.id = decorId(decorBase(furnishing.id), decorTurn(furnishing.id) + 1);
          paintFurnishing();
          return true;
        }
        if (e.key === "Enter") {
          void poseFurnishing();
          return true;
        }
        const shift: Record<string, [number, number]> = {
          ArrowLeft: [-1, 0],
          ArrowRight: [1, 0],
          ArrowUp: [0, -1],
          ArrowDown: [0, 1],
        };
        const v = shift[e.key];
        if (v) {
          furnishing.x += v[0] * PLACEMENT_STEP;
          furnishing.z += v[1] * PLACEMENT_STEP;
          paintFurnishing();
          return true;
        }
        return false;
      },
    });
  };
  return {
    snapshot: () => snapshot,
    /** For a tool wheel: the tool in hand and those of the pockets; `holdTool(null)` empties the hand. */
    tools: () => ({ held: heldTool(snapshot), owned: ownedTools(snapshot) }),
    holdTool: holdVillageTool,
    inVillage,
    hour: clockHour,
    projection: villageProjection,
    /** A recording starts from a village with no resident outside. */
    suspend: (value: boolean) => {
      villageSuspended = value;
    },
    drive: driveVillage,
    frame,
    show,
    mount,
    action: villageAction,
    furnishing: () => !!furnishing,
    panelOpen: () => !!villageUi?.isOpen(),
    closePanel: () => !!villageUi?.close(),
    /** What a document change does to the pockets: the returned commit applies it once the change is accepted. */
    planFurniture: (next: Readonly<SceneDocument>, charge = false) => {
      const plan = furnishingLedger.plan(next, snapshot, charge);
      return () => {
        plan.commit();
        store.change((s) => {
          s.pockets = plan.state.pockets;
          s.pending = plan.state.pending;
          s.collection = plan.state.collection;
        });
      };
    },
    adoptFurniture: (next: Readonly<SceneDocument>) => furnishingLedger.adopt(next),
    /** Whatever moves the village's furniture (a pose, putting away, undo) is saved with the village. */
    saveFurniture: (next: Readonly<SceneDocument>) => {
      if (importing || !inVillage() || !live()) return;
      const furniture = furnitureOf(next.objects);
      if (!sameFurniture(furniture, snapshot.world?.furniture ?? []))
        store.change((s) => {
          s.world = { version: 1, furniture };
        });
    },
    flush: () => {
      void store.flush();
    },
    dispose: () => {
      stopSnapshot();
      villageUi?.dispose();
      villagePickups.dispose();
      pralineLeaves.dispose();
      herbariumPlacement.dispose();
      frostWalk.dispose();
      frostPlacement.dispose();
      villageActivities.dispose();
      villageOrchard.dispose();
      villageGarden.dispose();
      villageEvents.dispose();
    },
  };
}
