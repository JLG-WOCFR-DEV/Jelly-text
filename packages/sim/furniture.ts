// Plan 019, phase 2: furniture standing on the island belongs to the save, not to the editor's draft.
import { isDecorItem, type DecorItemId } from "./catalogue.ts";

export type PlacedFurniture = { item: DecorItemId; position: [number, number, number] };
/** The `world` save module. Absent from a save written before it: the village then adopts the draft's furniture once. */
export type FurnitureState = { version: 1; furniture: PlacedFurniture[] };

export const MAX_FURNITURE = 400;
export function validateFurniture(raw: unknown): FurnitureState | undefined {
  if (raw === undefined) return undefined;
  const v = raw as FurnitureState;
  if (!v || v.version !== 1 || !Array.isArray(v.furniture) || v.furniture.length > MAX_FURNITURE)
    throw new Error("Meubles de l'île invalides.");
  for (const f of v.furniture)
    if (
      !f ||
      !isDecorItem(f.item) ||
      !Array.isArray(f.position) ||
      f.position.length !== 3 ||
      f.position.some((n) => typeof n !== "number" || !Number.isFinite(n) || Math.abs(n) > 10)
    )
      throw new Error("Meuble de l'île invalide.");
  return {
    version: 1,
    furniture: v.furniture.map((f) => ({ item: f.item, position: [f.position[0], f.position[1], f.position[2]] })),
  };
}
/** Furniture as listed in a scene document, in document order. */
export function furnitureOf(
  objects: readonly { decorItem?: DecorItemId; position: readonly [number, number, number] }[],
): PlacedFurniture[] {
  return objects
    .filter((o) => o.decorItem)
    .map((o) => ({ item: o.decorItem!, position: [o.position[0], o.position[1], o.position[2]] }));
}
export const sameFurniture = (a: readonly PlacedFurniture[], b: readonly PlacedFurniture[]): boolean =>
  JSON.stringify(a) === JSON.stringify(b);
