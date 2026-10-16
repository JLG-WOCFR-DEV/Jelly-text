import type { SceneDocument } from "../app/types.ts";
import { solidFromPosition, type SolidBody } from "./solids.ts";

// Matches the wall slabs and inset window in scripts/build-salon.py (metres, Y-up).
export const SALON_WALLS: readonly SolidBody[] = [
  { id: "salon:back", kind: "block", px: .08, py: .215, pz: -.425, hx: .58, hy: .215, hz: .008 },
  { id: "salon:left-lower", kind: "block", px: -.5, py: .085, pz: -.10, hx: .008, hy: .085, hz: .325 },
  { id: "salon:left-upper", kind: "block", px: -.5, py: .407, pz: -.10, hx: .008, hy: .023, hz: .325 },
  { id: "salon:left-back", kind: "block", px: -.5, py: .277, pz: -.374, hx: .008, hy: .107, hz: .051 },
  { id: "salon:left-front", kind: "block", px: -.5, py: .277, pz: .109, hx: .008, hy: .107, hz: .116 },
  { id: "salon:window", kind: "block", px: -.511, py: .277, pz: -.22, hx: .003, hy: .103, hz: .103 },
];

export function sceneSolids(document: Readonly<SceneDocument>): SolidBody[] {
  const props = document.objects.filter(object => object.prop).map(object => solidFromPosition(object.id, object.prop!, object.position, object.geometry.size));
  return document.floor === "salon" ? [...props, ...SALON_WALLS.map(wall => ({ ...wall }))] : props;
}
