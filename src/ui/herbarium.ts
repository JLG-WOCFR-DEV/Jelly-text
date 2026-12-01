import { el, createButton } from "./controls.ts";
import {
  PRALINE_LEAVES,
  herbariumComplete,
  herbariumHint,
  pralineWalkAvailable,
  villageSeason,
  type PralineLeafId,
} from "#sim/herbarium.ts";
import type { VillageState } from "#sim/store.ts";

export function leafDrawing(ids: readonly PralineLeafId[], outline = true): SVGSVGElement {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 100 100");
  svg.setAttribute("aria-hidden", "true");
  svg.classList.add("herbarium-drawing");
  if (outline) {
    const leaf = document.createElementNS(svg.namespaceURI, "path");
    leaf.setAttribute("d", "M50 95 C-5 80 -2 32 50 3 C102 32 105 80 50 95Z");
    leaf.setAttribute("fill", "#e7bf84");
    leaf.setAttribute("stroke", "#9a683a");
    leaf.setAttribute("stroke-width", "2");
    svg.append(leaf);
  }
  for (const id of ids)
    for (const points of PRALINE_LEAVES.find((l) => l.id === id)!.ink) {
      const line = document.createElementNS(svg.namespaceURI, "polyline");
      line.setAttribute("points", points.map((p) => p.join(",")).join(" "));
      line.setAttribute("fill", "none");
      line.setAttribute("stroke", "#69401e");
      line.setAttribute("stroke-width", "3");
      line.setAttribute("stroke-linecap", "round");
      line.setAttribute("stroke-linejoin", "round");
      svg.append(line);
    }
  return svg;
}
export function pralinePortrait(item: string): SVGSVGElement | null {
  return item === "biscuit-leaf"
    ? leafDrawing(["river"])
    : item === "leafstamp"
      ? leafDrawing(["river", "tree", "tea"])
      : null;
}
export function herbariumPage(s: VillageState, start: () => void): HTMLElement {
  const page = el("div", "herbarium-page");
  page.dataset.testid = "herbarium-pages";
  page.append(
    el(
      "p",
      "herbarium-season",
      villageSeason(s.day) === "praline" ? "La saison du praliné" : "Promenade souvenir · praliné",
    ),
  );
  page.append(
    el(
      "p",
      undefined,
      "Dragée a remarqué trois feuilles de biscuit. Leurs nervures semblent cacher le même dessin. Observe-les dans la ville, dans l'ordre que tu veux.",
    ),
  );
  const found = PRALINE_LEAVES.filter((l) => s.herbarium.observations[l.id]);
  const progress = el("p", "herbarium-progress", `${found.length} / 3 feuilles observées`);
  progress.dataset.testid = "herbarium-progress";
  page.append(progress);
  if (!pralineWalkAvailable(s)) {
    const b = createButton("Faire la promenade de praliné", start);
    b.dataset.testid = "herbarium-start";
    page.append(b);
  }
  const list = el("ol", "herbarium-specimens");
  for (const leaf of PRALINE_LEAVES) {
    const row = el("li"),
      date = s.herbarium.observations[leaf.id];
    row.dataset.leaf = leaf.id;
    row.append(
      leafDrawing(date ? [leaf.id] : []),
      el("h3", undefined, leaf.name),
      el("p", undefined, date ? leaf.detail : leaf.place),
      el("small", undefined, date ? `Observée le ${date}` : "À observer. Aucune place nécessaire dans les poches."),
    );
    list.append(row);
  }
  page.append(list);
  if (herbariumComplete(s.herbarium)) {
    const figure = el("figure", "herbarium-comparison");
    figure.dataset.testid = "herbarium-cup";
    figure.append(
      leafDrawing(["river", "tree", "tea"], false),
      el(
        "figcaption",
        undefined,
        "Les trois nervures réunies dessinent une tasse : un bol, une anse et de la vapeur. Retrouve ce signe au salon de thé.",
      ),
    );
    page.append(figure);
  }
  const note = createButton("Lire la note de Dragée", () => {
    hint.hidden = !hint.hidden;
    note.setAttribute("aria-expanded", String(!hint.hidden));
  });
  note.setAttribute("aria-expanded", "false");
  note.setAttribute("aria-controls", "herbarium-hint");
  const hint = el("p", "herbarium-hint", herbariumHint(s));
  hint.id = "herbarium-hint";
  hint.hidden = true;
  page.append(note, hint);
  if (s.herbarium.tea)
    page.append(
      el(
        "p",
        "herbarium-memory",
        `Goûter partagé le ${s.herbarium.tea.day} : ${s.herbarium.tea.flavor === "cocoa" ? "cacao" : "noisette"}.`,
      ),
    );
  if (s.herbarium.souvenir)
    page.append(
      el(
        "p",
        "herbarium-memory",
        `Cachet de feuille reçu le ${s.herbarium.souvenir}.${s.pending.some((p) => p.item === "leafstamp") ? " Il t'attend dans le courrier." : " Tu peux l'exposer depuis les poches."}`,
      ),
    );
  return page;
}
