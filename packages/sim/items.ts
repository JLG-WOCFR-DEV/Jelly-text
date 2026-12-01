import { ITEM_DEFS } from "#content/index.ts";
import { hash } from "./clock.ts";
import { critter, unassessedFossil, UNASSESSED_NAME } from "./critters.ts";
import { plantName } from "./plants.ts";
import type { Pocket, VillageState } from "./store.ts";
import type { SceneDocument } from "../../src/app/types.ts";
import { sceneSolids } from "../../src/physics/scene-solids.ts";
import { sceneWaters } from "../../src/physics/scene-waters.ts";
import { heightOnSolid } from "../../src/physics/solids.ts";
import { TOWN, TOWN_SCALE as K } from "../../src/physics/town-layout.ts";

/** Every find, tool and piece of furniture, in Bonbonthèque order (`items.json`). */
export const ITEMS = ITEM_DEFS;
export type ItemId = string;
/** An item's name, or a critter's when one is in the pockets; a fossil keeps its secret until it is assessed. */
export const itemName = (id: string): string =>
  ITEMS.find((item) => item.id === id)?.name ??
  critter(id)?.name ??
  plantName(id) ??
  (unassessedFossil(id) ? UNASSESSED_NAME : id);
export const countItem = (s: Pick<VillageState, "pockets">, id: string): number =>
  s.pockets.filter((p) => p.item === id).reduce((n, p) => n + p.quantity, 0);
/** All or nothing: a full bag never destroys the pickup or the recipe ingredients. */
export function putItem(pockets: readonly Pocket[], item: string, quantity = 1, capacity = 20): Pocket[] | null {
  if (
    !Number.isInteger(quantity) ||
    quantity < 1 ||
    quantity > 200 ||
    !Number.isInteger(capacity) ||
    capacity < 1 ||
    capacity > 200
  )
    return null;
  const next = structuredClone(pockets) as Pocket[];
  let left = quantity;
  for (const p of next)
    if (p.item === item) {
      const take = Math.min(10 - p.quantity, left);
      p.quantity += take;
      left -= take;
    }
  while (left && next.length < capacity) {
    const take = Math.min(10, left);
    next.push({ item, quantity: take });
    left -= take;
  }
  return left ? null : next;
}
export function takeItem(pockets: readonly Pocket[], item: string, quantity = 1): Pocket[] | null {
  if (
    !Number.isInteger(quantity) ||
    quantity < 1 ||
    pockets.filter((p) => p.item === item).reduce((n, p) => n + p.quantity, 0) < quantity
  )
    return null;
  let left = quantity;
  return pockets
    .map((p) => {
      const take = p.item === item ? Math.min(p.quantity, left) : 0;
      left -= take;
      return { ...p, quantity: p.quantity - take };
    })
    .filter((p) => p.quantity > 0);
}
/** A find on the ground; `y`, its ground's height when that is not the town's (a plateau); `wear`, the uses a tool put down had already given. */
export type Pickup = { id: string; item: ItemId; x: number; z: number; y?: number; wear?: number };
/** Same scene solids/waters as floor-seating, including footprint clearance. */
export function dryPoint(doc: Readonly<SceneDocument>, x: number, z: number, radius = 0.015): boolean {
  const waters = sceneWaters(doc),
    solids = sceneSolids(doc),
    base = TOWN.base.top * K;
  for (const dx of [-radius, 0, radius])
    for (const dz of [-radius, 0, radius]) {
      const px = x + dx,
        pz = z + dz;
      if (
        waters.some((w) =>
          w.kind === "reach"
            ? px >= w.x0 && px <= w.x1 && pz >= w.z0 && pz <= w.z1
            : Math.hypot(px - w.x, pz - w.z) <= w.radius,
        )
      )
        return false;
      let ground = false;
      for (const s of solids) {
        const h = heightOnSolid(s, px, pz);
        if (h === null) continue;
        if (h > base + 0.012) return false;
        if (Math.abs(h - base) < 0.004) ground = true;
      }
      // Something must carry the find at the town's level: a bank of the town or the island's beach and meadows.
      if (!ground) return false;
    }
  return true;
}
export function dailyPickups(day: string, doc: Readonly<SceneDocument>): Pickup[] {
  const result: Pickup[] = [];
  for (let n = 0; n < 16; n++)
    for (let attempt = 0; attempt < 2000; attempt++) {
      const seed = hash(`${day}:pickup:${n}:${attempt}`),
        x = (((seed & 65535) / 65535) * 1.26 - 0.63) * K,
        z = (((seed >>> 16) / 65535) * 0.86 - 0.43) * K;
      if (!dryPoint(doc, x, z, 0.023) || result.some((p) => Math.hypot(p.x - x, p.z - z) < 0.07)) continue;
      const nearRiver = TOWN.river.segments.some(
        (r) => x / K >= r.x0 - 0.075 && x / K <= r.x1 + 0.075 && z / K >= r.z0 - 0.075 && z / K <= r.z1 + 0.075,
      );
      const underTree = TOWN.trees.some((t) => Math.hypot(x / K - t[0], z / K - t[1]) < 0.1);
      const item: ItemId =
        n === 15 && hash(day) % 3 === 0 ? "feather" : underTree ? "dragee" : nearRiver ? "berlingot" : "sugar";
      result.push({ id: `${day}:${n}`, item, x, z });
      break;
    }
  return result;
}
export function collect(s: VillageState, pickup: Pickup): boolean {
  if (s.collected.includes(pickup.id)) return false;
  const pockets = putItem(s.pockets, pickup.item);
  if (!pockets) return false;
  s.pockets = pockets;
  s.collected.push(pickup.id);
  if (!unassessedFossil(pickup.item)) s.collection[pickup.item] ??= s.day;
  // A worn tool picked up again is still worn; beside a tool already in use, the more worn of the two is the one in use.
  if (pickup.wear) s.tools.wear[pickup.item] = Math.max(s.tools.wear[pickup.item] ?? 0, pickup.wear);
  return true;
}
/** Daily tree flags reconstruct fallen cotton without storing any scene position. */
export function fallenCotton(
  day: string,
  doc: Readonly<SceneDocument>,
  daily: Readonly<Record<string, number>>,
): Pickup[] {
  const result: Pickup[] = [];
  TOWN.trees.forEach((tree, index) => {
    if (!daily[`tree:${index}`]) return;
    const count = 1 + (hash(`${day}:tree:${index}`) % 3);
    for (let n = 0; n < count; n++)
      for (let attempt = 0; attempt < 64; attempt++) {
        const angle = (attempt * Math.PI) / 8,
          radius = 0.065 + Math.floor(attempt / 16) * 0.025 + n * 0.012,
          x = tree[0] * K + Math.cos(angle) * radius,
          z = tree[1] * K + Math.sin(angle) * radius;
        if (dryPoint(doc, x, z)) {
          result.push({ id: `cotton-${index}-${n}`, item: "cotton", x, z });
          break;
        }
      }
  });
  return result;
}
