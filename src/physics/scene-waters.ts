import type { SceneDocument } from "../app/types.ts";
import { hasCandy, hasTown } from "../app/floor.ts";
import { CANDY } from "./candy-layout.ts";
import { TOWN, TOWN_SCALE } from "./town-layout.ts";
import { islandWaters, townIsland } from "#world/island.ts";
import type { WaterRegion } from "./world.ts";

/** The shallow waters of a decor: river reaches with their current, and still pools. */
export function sceneWaters(document: Readonly<SceneDocument>): WaterRegion[] {
  if (hasCandy(document.floor)) {
    const { river, base } = CANDY;
    return [
      {
        kind: "reach",
        x0: -river.hx,
        x1: river.hx,
        z0: -base.hz,
        z1: base.hz,
        level: river.level,
        fx: 0,
        fz: river.flow,
      },
    ];
  }
  if (hasTown(document.floor)) {
    const { river, fountain } = TOWN,
      k = TOWN_SCALE;
    return [
      ...river.segments.map((s) => ({
        kind: "reach" as const,
        x0: s.x0 * k,
        x1: s.x1 * k,
        z0: s.z0 * k,
        z1: s.z1 * k,
        level: river.level * k,
        fx: s.flow[0] * river.speed,
        fz: s.flow[1] * river.speed,
      })),
      {
        kind: "pool",
        x: fountain.x * k,
        z: fountain.z * k,
        radius: (fountain.radius - fountain.rimThickness) * k,
        level: fountain.level * k,
      },
      ...islandWaters(townIsland()),
    ];
  }
  return [];
}
