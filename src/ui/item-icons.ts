import { unassessedFossil } from "#sim/critters.ts";
import { el } from "./controls.ts";

const portraits = import.meta.glob<string>("../assets/item-icons/*.png", {
  eager: true,
  query: "?url&no-inline",
  import: "default",
});
/** Unknown fossils share one image: their species must stay secret until assessment. */
export const itemIconUrl = (id: string): string | undefined =>
  portraits[`../assets/item-icons/${(unassessedFossil(id) ? "unassessed" : id).replaceAll(":", "-")}.png`];
/** Decorative beside the item name; the same image serves pockets, shops and the Bonbonthèque. */
export function itemPortrait(id: string): HTMLImageElement | null {
  const src = itemIconUrl(id);
  if (!src) return null;
  const img = el("img", "village-preview");
  img.src = src;
  img.alt = "";
  img.width = img.height = 128;
  img.loading = "lazy";
  img.decoding = "async";
  return img;
}
