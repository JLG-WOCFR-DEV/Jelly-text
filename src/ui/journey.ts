import type { JourneyStep } from "#sim/journey.ts";
import { el } from "./controls.ts";

const prompts = {
  gather: [1, "Ramasse une trouvaille", "Approche-toi du repère et ramasse ce qui brille au sol."],
  sell: [2, "Vends ta trouvaille", "Suis le repère jusqu’au comptoir de la pâtisserie."],
  rod: [3, "Reçois ta canne", "Demande la canne au comptoir de la pâtisserie."],
  fish: [4, "Pêche un poisson", "Suis le repère jusqu’à la berge, puis lance ta ligne."],
  donate: [5, "Offre ta prise à Pistache", "La Bonbonthèque est dans la tour. Entre pour faire ton don."],
} as const;

export function mountJourney(root: HTMLElement, hud: HTMLElement) {
  const card = el("section", "village-journey");
  card.hidden = true;
  card.dataset.testid = "village-journey";
  card.setAttribute("role", "status");
  card.setAttribute("aria-atomic", "true");
  const progress = el("p", "journey-progress");
  const title = el("h2");
  const hint = el("p");
  card.append(progress, title, hint);
  hud.append(card);
  const pin = el("span", "village-journey-pin");
  pin.setAttribute("aria-hidden", "true");
  pin.hidden = true;
  root.append(pin);
  const touch = matchMedia("(any-pointer: coarse)").matches;
  let key = "";
  return {
    render(step?: JourneyStep, point?: { x: number; y: number; edge: boolean; angle: number }, phase?: string) {
      card.hidden = !step || step === "done";
      pin.hidden = card.hidden || !point;
      if (!step || step === "done") return;
      const next = `${step}:${phase ?? ""}`;
      if (key !== next) {
        key = next;
        const [index, heading, instructions] = prompts[step];
        progress.textContent = `Premier jour · ${index} sur 5`;
        title.textContent = heading;
        hint.textContent = phase === "bite" ? (touch ? "Plouf ! Appuie sur Ferrer." : "Plouf ! Appuie sur E pour ferrer.") :
          phase === "waiting" ? "Regarde le bouchon et attends le plouf." : instructions;
        card.dataset.step = step;
      }
      if (point) {
        pin.style.transform = `translate(${Math.round(point.x)}px, ${Math.round(point.y)}px) rotate(${point.angle}rad)`;
        pin.classList.toggle("points-out", point.edge);
      }
    },
    dispose() { card.remove(); pin.remove(); },
  };
}
