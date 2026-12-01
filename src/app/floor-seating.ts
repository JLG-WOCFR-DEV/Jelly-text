import type { FloorKind, SceneDocument, SceneObject, Vec3 } from "./types.ts";
import { createWelcomeDocument, validateScene } from "./scene.ts";
import { hasBasin, hasSalon, salonShiftZ } from "./floor.ts";
import { sceneSolids } from "../physics/scene-solids.ts";
import { sceneWaters } from "../physics/scene-waters.ts";
import { heightOnSolid, solidExtents } from "../physics/solids.ts";
import { CANDY } from "../physics/candy-layout.ts";
import { TOWN, TOWN_SCALE } from "../physics/town-layout.ts";
import { BASIN } from "../physics/water.ts";
import { bodyHalfHeight, type BodySample } from "../sdf/field.ts";
import { getGlyph } from "../sdf/glyphs.ts";
import { mascotShapeBounds } from "../sdf/mascot-shapes.ts";
import { LETTER, PHYS } from "../constants.ts";
import { EXPLORE_JUMP } from "../explore.ts";

/** Identity, framing and the chosen hour do not alter the authored welcome objects. */
export function isWelcomeDocument(document: Readonly<SceneDocument>): boolean {
  const comparable = (doc: Readonly<SceneDocument>) =>
    JSON.stringify({
      ...doc,
      camera: null,
      light: { ...doc.light, hour: null },
      objects: doc.objects.map(({ companionId: _identity, ...object }) => object),
    });
  return comparable(document) === comparable(validateScene(createWelcomeDocument(document.floor)));
}

function footprint(object: SceneObject) {
  const size = object.geometry.size;
  if (object.prop) return { ...solidExtents(object.prop, size), half: solidExtents(object.prop, size).hy };
  const shape = object.mascot ? mascotShapeBounds(object.mascotShape) : null;
  const glyph = getGlyph(object.char),
    round = LETTER.round * size * object.geometry.roundness;
  const hx = shape
    ? Math.max(-shape.min[0], shape.max[0]) * LETTER.height * size
    : glyph.kind === "blob"
      ? 0.034 * size
      : (glyph.width / 2) * LETTER.height * size + round;
  const hz = shape
    ? Math.max(-shape.min[2], shape.max[2]) * LETTER.height * size
    : LETTER.thick * size * object.geometry.thickness * 0.6;
  const sample: BodySample = {
    id: 0,
    flavor: object.flavor,
    px: 0,
    py: 0,
    pz: 0,
    grabbing: false,
    grabLocalX: 0,
    grabLocalY: 0,
    grabLocalZ: 0,
    grabDispX: 0,
    grabDispY: 0,
    grabDispZ: 0,
    fusion: 0,
    radius: 0.04,
    char: object.char,
    mascot: object.mascot,
    mascotShape: object.mascotShape,
    geometry: object.geometry,
    scale: 1,
    squash: 1,
    slurp: 0,
  };
  return { hx, hz, half: bodyHalfHeight(sample) };
}

/** A deterministic authoring edit, independent of the live solver and its velocities. */
export function seatObjectsForFloor(document: Readonly<SceneDocument>, floor: FloorKind): SceneDocument {
  const next = structuredClone(document) as SceneDocument;
  next.floor = floor;
  const waters = sceneWaters(next),
    base = floor === "town" ? TOWN.base.top * TOWN_SCALE : floor === "candy" ? CANDY.base.top : 0;
  const bounds =
    floor === "town"
      ? [-TOWN.base.hx * TOWN_SCALE, TOWN.base.hx * TOWN_SCALE, -TOWN.base.hz * TOWN_SCALE, TOWN.base.hz * TOWN_SCALE]
      : floor === "candy"
        ? [-CANDY.base.hx, CANDY.base.hx, -CANDY.base.hz, CANDY.base.hz]
        : hasSalon(floor)
          ? [-0.48, 0.64, -0.405 + salonShiftZ(floor), 0.5]
          : [-1.95, 1.95, -1.95, 1.95];
  const roots = next.objects.filter((object) => !object.graftedTo);
  const groups: SceneObject[][] = [];
  for (const object of roots) {
    const word = !object.prop && object.char !== "blob";
    const previous = groups.at(-1);
    if (word && previous?.every((item) => !item.prop && item.char !== "blob")) previous.push(object);
    else groups.push([object]);
  }
  const original = new Map(document.objects.map((object) => [object.id, object]));
  const height = (object: SceneObject, x: number, z: number, solids: ReturnType<typeof sceneSolids>): number | null => {
    const { hx, hz } = footprint(object);
    if (x - hx < bounds[0]! || x + hx > bounds[1]! || z - hz < bounds[2]! || z + hz > bounds[3]!) return null;
    let top = base;
    // Check the footprint, not only the centre: no half-letter hangs in the canal or a wall.
    for (const dx of [-hx, 0, hx])
      for (const dz of [-hz, 0, hz]) {
        const px = x + dx,
          pz = z + dz;
        if (
          waters.some((w) =>
            w.kind === "reach"
              ? px >= w.x0 && px <= w.x1 && pz >= w.z0 && pz <= w.z1
              : Math.hypot(px - w.x, pz - w.z) <= w.radius,
          )
        )
          return null;
        if (hasBasin(floor) && Math.hypot(px / (BASIN.rx * BASIN.outer), pz / (BASIN.rz * BASIN.outer)) <= 1)
          return null;
        for (const solid of solids) {
          const y = heightOnSolid(solid, px, pz);
          if (y === null) continue;
          if (solid.surface === "wall" || y - base > EXPLORE_JUMP ** 2 / (2 * PHYS.gravity)) return null;
          top = Math.max(top, y);
        }
      }
    return top;
  };
  function seat(group: SceneObject[]): boolean {
    const ids = new Set(group.map((object) => object.id));
    const attached = (object: SceneObject): boolean =>
      !!object.graftedTo &&
      (ids.has(object.graftedTo.host) || attached(next.objects.find((item) => item.id === object.graftedTo!.host)!));
    const members = [...group, ...next.objects.filter((object) => attached(object))];
    const solids = sceneSolids({ ...next, objects: next.objects.filter((object) => !ids.has(object.id)) });
    const valid = (dx: number, dz: number) =>
      members.every((object) => height(object, object.position[0] + dx, object.position[2] + dz, solids) !== null);
    let offset: [number, number] | null = valid(0, 0) ? [0, 0] : null;
    const cx = group.reduce((sum, object) => sum + object.position[0], 0) / group.length;
    const cz = group.reduce((sum, object) => sum + object.position[2], 0) / group.length;
    const anchorX = Math.min(bounds[1]!, Math.max(bounds[0]!, cx)),
      anchorZ = Math.min(bounds[3]!, Math.max(bounds[2]!, cz));
    const spanX =
      Math.max(...members.map((o) => o.position[0] + footprint(o).hx)) -
      Math.min(...members.map((o) => o.position[0] - footprint(o).hx));
    const spanZ =
      Math.max(...members.map((o) => o.position[2] + footprint(o).hz)) -
      Math.min(...members.map((o) => o.position[2] - footprint(o).hz));
    if (!offset && (spanX > bounds[1]! - bounds[0]! || spanZ > bounds[3]! - bounds[2]!)) return false;
    const limit = Math.hypot(bounds[1]! - bounds[0]!, bounds[3]! - bounds[2]!);
    // Concentric turns of a 2 cm spiral; candidates have at most 2 cm of arc between them.
    for (let radius = 0; !offset && radius <= limit; radius += 0.02) {
      const count = Math.max(1, Math.ceil((2 * Math.PI * radius) / 0.02));
      for (let i = 0; i < count; i++) {
        const angle = (i / count) * Math.PI * 2,
          dx = anchorX - cx + Math.cos(angle) * radius,
          dz = anchorZ - cz + Math.sin(angle) * radius;
        if (valid(dx, dz)) {
          offset = [dx, dz];
          break;
        }
      }
    }
    if (!offset) return false;
    for (const object of group) {
      const x = object.position[0] + offset[0],
        z = object.position[2] + offset[1],
        top = height(object, x, z, solids)!;
      const moved = offset[0] !== 0 || offset[1] !== 0;
      object.position = [
        x,
        moved || object.position[1] - footprint(object).half < top
          ? top + footprint(object).half + 0.002
          : object.position[1],
        z,
      ];
    }
    return true;
  }
  for (const group of groups)
    if (!seat(group)) {
      for (const object of group)
        if (!seat([object])) throw new Error("Ce décor ne contient pas de place sèche assez grande pour cet objet.");
    }
  const followed = new Set<string>();
  const follow = (object: SceneObject): void => {
    if (!object.graftedTo || followed.has(object.id)) return;
    const host = next.objects.find((item) => item.id === object.graftedTo!.host)!;
    follow(host);
    const beforeHost = original.get(host.id)!,
      before = original.get(object.id)!;
    object.position = before.position.map((v, i) => v + host.position[i]! - beforeHost.position[i]!) as Vec3;
    followed.add(object.id);
  };
  for (const object of next.objects) follow(object);
  return next;
}
