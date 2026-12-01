import { el, createButton } from "./controls.ts";
import {
  FROST_SITES,
  crystalLines,
  frostWalkAvailable,
  frostHint,
  type FrostPattern,
  type FrostSiteId,
} from "#sim/frost.ts";
import { villageSeason } from "#sim/herbarium.ts";
import type { VillageState } from "#sim/store.ts";

export function crystalDrawing(pattern: FrostPattern): SVGSVGElement {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 100 100");
  svg.setAttribute("aria-hidden", "true");
  svg.classList.add("herbarium-drawing", "frost-drawing");
  for (const points of crystalLines(pattern)) {
    const line = document.createElementNS(svg.namespaceURI, "polyline");
    line.setAttribute("points", points.map((p) => p.join(",")).join(" "));
    line.setAttribute("fill", "none");
    line.setAttribute("stroke", "#54644f");
    line.setAttribute("stroke-width", "3");
    line.setAttribute("stroke-linecap", "round");
    svg.append(line);
  }
  return svg;
}
export function frostLanternDrawing(): SVGSVGElement {
  const svg = crystalDrawing("star"),
    ink = [...svg.children];
  svg.replaceChildren();
  const frame = document.createElementNS(svg.namespaceURI, "path");
  frame.setAttribute("d", "M25 29 H75 V84 H25 Z M20 25 H80 M20 88 H80 M39 24 V15 Q50 3 61 15 V24");
  frame.setAttribute("fill", "#ffe3a6");
  frame.setAttribute("stroke", "#876649");
  frame.setAttribute("stroke-width", "4");
  frame.setAttribute("stroke-linejoin", "round");
  svg.append(frame);
  const motif = document.createElementNS(svg.namespaceURI, "g");
  motif.setAttribute("transform", "translate(25 32) scale(.5)");
  motif.append(...ink);
  svg.append(motif);
  return svg;
}
export function frostPage(
  s: VillageState,
  replay: (active: boolean) => void,
  compare: (a: FrostSiteId, b: FrostSiteId) => void,
  message = "",
): HTMLElement {
  const page = el("div", "herbarium-page");
  page.dataset.testid = "frost-pages";
  page.append(
    el("p", "herbarium-season", villageSeason(s.day) === "frost" ? "La saison du givre" : "Promenade souvenir · givre"),
    el(
      "p",
      undefined,
      "Le sucre dessine des cristaux sur les fenêtres. Observe leurs branches et retrouve deux façades qui portent le même motif. Rien à ramasser, ni à dépenser.",
    ),
  );
  if (villageSeason(s.day) !== "frost") {
    const active = frostWalkAvailable(s),
      button = createButton(active ? "Revenir à la saison du village" : "Faire la promenade du givre", () =>
        replay(!active),
      );
    button.dataset.testid = active ? "frost-return" : "frost-start";
    page.append(button);
  }
  if (message) {
    const note = el("p", "herbarium-memory", message);
    note.dataset.testid = "frost-comparison-message";
    note.setAttribute("role", "status");
    page.append(note);
  }
  const list = el("ul", "herbarium-specimens");
  for (const site of FROST_SITES) {
    const row = el("li"),
      date = s.frost.observations[site.id],
      drawing = crystalDrawing(site.pattern);
    if (!date) drawing.replaceChildren();
    row.append(
      drawing,
      el("h3", undefined, site.name),
      el("p", undefined, date ? site.detail : site.place),
      el("small", undefined, date ? `Observée le ${date}` : "À observer dans le village."),
    );
    list.append(row);
  }
  page.append(list);
  if (s.frost.matched) {
    const note = el(
      "p",
      "herbarium-memory",
      `Motif reconnu le ${s.frost.matched}. La boulangerie et le salon portent la même étoile à six branches. Un cacao ou une lanterne t'attendent au salon de thé.`,
    );
    note.dataset.testid = "frost-matched";
    page.append(note);
  } else {
    const found = FROST_SITES.filter((p) => s.frost.observations[p.id]);
    for (let a = 0; a < found.length; a++)
      for (let b = a + 1; b < found.length; b++) {
        const left = found[a]!,
          right = found[b]!,
          button = createButton(`Même cristal : ${left.short} et ${right.short}`, () => compare(left.id, right.id));
        button.dataset.testid = `frost-match-${left.id}-${right.id}`;
        button.disabled = !frostWalkAvailable(s);
        page.append(button);
      }
    if (found.length < 2)
      page.append(el("p", undefined, "Le carnet te proposera de comparer deux fenêtres après les avoir observées."));
  }
  const hint = el("p", "herbarium-hint", frostHint(s));
  hint.id = "frost-hint";
  hint.hidden = true;
  const help = createButton("Lire la note de Caramel", () => {
    hint.hidden = !hint.hidden;
    help.setAttribute("aria-expanded", String(!hint.hidden));
  });
  help.setAttribute("aria-expanded", "false");
  help.setAttribute("aria-controls", hint.id);
  page.append(help, hint);
  if (s.frost.ritual)
    page.append(
      el(
        "p",
        "herbarium-memory",
        `Première pause le ${s.frost.ritual.day} : ${s.frost.ritual.kind === "cocoa" ? "un cacao chaud" : "la lanterne allumée"}. Tu peux refaire ce rituel sans nouvelle récompense.`,
      ),
    );
  if (s.frost.souvenir)
    page.append(
      el(
        "p",
        "herbarium-memory",
        `Lanterne givrée reçue le ${s.frost.souvenir}. ${s.pending.some((p) => p.item === "frostlantern") ? "Elle t'attend au courrier." : "Tu peux l'exposer depuis les poches."}`,
      ),
    );
  return page;
}
