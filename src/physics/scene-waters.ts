import type { SceneDocument } from "../app/types.ts";
import { hasCandy, hasTown } from "../app/floor.ts";
import { CANDY } from "./candy-layout.ts";
import { TOWN } from "./town-layout.ts";
import type { WaterRegion } from "./world.ts";

/** The shallow waters of a decor: river reaches with their current, and still pools. */
export function sceneWaters(document: Readonly<SceneDocument>): WaterRegion[] {
  if (hasCandy(document.floor)) {
    const { river, base } = CANDY;
    return [{ kind: "reach", x0: -river.hx, x1: river.hx, z0: -base.hz, z1: base.hz, level: river.level, fx: 0, fz: river.flow }];
  }
  if (hasTown(document.floor)) {
    const { river, fountain } = TOWN;
    return [
      ...river.segments.map(s => ({ kind: "reach" as const, x0: s.x0, x1: s.x1, z0: s.z0, z1: s.z1, level: river.level, fx: s.flow[0] * river.speed, fz: s.flow[1] * river.speed })),
      { kind: "pool", x: fountain.x, z: fountain.z, radius: fountain.radius - fountain.rimThickness, level: fountain.level },
    ];
  }
  return [];
}
