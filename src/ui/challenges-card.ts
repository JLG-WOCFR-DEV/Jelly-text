import { COLOR_OPTIONS, type AppCommand, type AppState, type CommandResult } from "../app/index.ts";
import { floorWithBasin, hasBasin, hasSalon } from "../app/floor.ts";
import { CHALLENGES, type ChallengeId, type ChallengeLog } from "../services/challenges.ts";
import { createButton, el } from "./controls.ts";

/** Goals grouped by place, in the Mascot panel. The record lives in this browser. */
export function mountChallengesCard(
  log: ChallengeLog,
  options: {
    run: (command: AppCommand) => Promise<CommandResult>;
    onError?: (error: unknown) => void;
    confirm?: (text: string) => boolean;
  },
) {
  const element = el("section", "challenges-card");
  element.dataset.testid = "challenges";
  const head = el("div", "challenges-head");
  const title = el("h3", undefined, "Défis du salon");
  const count = el("span", "challenges-count");
  count.dataset.testid = "challenges-count";
  head.append(title, count);
  const list = el("ul", "challenges-list");
  const townHead = el("div", "challenges-head"),
    townCount = el("span", "challenges-count");
  townHead.append(el("h3", undefined, "Mini-ville"), townCount);
  townCount.dataset.testid = "challenges-town-count";
  const townList = el("ul", "challenges-list");
  townList.setAttribute("aria-label", "Défis de la mini-ville");
  const townChallenges = CHALLENGES.filter((challenge) => challenge.id.startsWith("town-"));
  const salonChallenges = CHALLENGES.filter((challenge) => !challenge.id.startsWith("town-"));
  const rows = new Map<ChallengeId, { row: HTMLLIElement; mark: HTMLSpanElement }>();
  for (const challenge of CHALLENGES) {
    const row = el("li"),
      mark = el("span", "challenge-mark");
    row.dataset.testid = `challenge-${challenge.id}`;
    row.append(mark, el("span", undefined, challenge.label));
    rows.set(challenge.id, { row, mark });
    (challenge.id.startsWith("town-") ? townList : list).append(row);
  }
  const banner = el("p", "challenges-banner", "Bravo, tu connais tout le salon.");
  banner.dataset.testid = "challenges-banner";
  banner.hidden = true;
  function celebrate() {
    const layer = el("div", "challenge-celebration");
    layer.dataset.testid = "challenges-celebration";
    const toast = el("p", "challenge-celebration-toast", "Tous les défis réussis !");
    toast.dataset.testid = "challenges-finale";
    toast.setAttribute("role", "status");
    layer.append(toast);
    if (!(typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches)) {
      for (let i = 0; i < 24; i++) {
        const particle = el("span", "challenge-confetti");
        particle.setAttribute("aria-hidden", "true");
        particle.style.setProperty("--confetti-color", COLOR_OPTIONS[i % COLOR_OPTIONS.length]!.swatch);
        particle.style.setProperty("--confetti-x", `${(i * 37 + 7) % 100}%`);
        particle.style.setProperty("--confetti-drift", `${((i % 7) - 3) * 16}px`);
        particle.style.setProperty("--confetti-turn", `${360 + (i % 5) * 180}deg`);
        layer.append(particle);
      }
    }
    (element.closest(".shell") ?? element).append(layer);
    setTimeout(() => layer.remove(), 5000);
  }

  const where = el("p", "control-hint");
  const goSalon = createButton(
    "Aller au salon",
    () => options.run({ type: "setFloor", floor: "salon" }),
    options.onError,
  );
  goSalon.dataset.testid = "challenges-go-salon";
  const goTown = createButton(
    "Aller dans la mini-ville",
    () => options.run({ type: "setFloor", floor: "town" }),
    options.onError,
  );
  goTown.dataset.testid = "challenges-go-town";
  const addBasin = createButton(
    "Ajouter le bassin",
    () => options.run({ type: "setFloor", floor: floorWithBasin(latest?.document.floor ?? "salon") }),
    options.onError,
  );
  addBasin.dataset.testid = "challenges-add-basin";
  const reset = createButton(
    "Recommencer les défis",
    () => {
      if (!(options.confirm ?? ((text) => window.confirm(text)))("Effacer les défis réussis dans ce navigateur ?"))
        return;
      log.reset();
      if (latest) render(latest);
    },
    options.onError,
  );
  reset.classList.add("challenges-reset");
  reset.dataset.testid = "challenges-reset";
  element.append(head, banner, list, townHead, townList, where, goSalon, goTown, addBasin, reset);
  let latest: Readonly<AppState> | null = null;

  function render(state: Readonly<AppState>): void {
    latest = state;
    const done = log.done();
    banner.hidden = !salonChallenges.every((item) => done.has(item.id));
    if (log.takeCelebration()) celebrate();
    count.textContent = `${salonChallenges.filter((challenge) => done.has(challenge.id)).length} / ${salonChallenges.length}`;
    townCount.textContent = `${townChallenges.filter((challenge) => done.has(challenge.id)).length} / ${townChallenges.length}`;
    for (const [id, { row, mark }] of rows) {
      const met = done.has(id);
      row.classList.toggle("is-met", met);
      mark.textContent = met ? "✓" : "○";
      row.setAttribute(
        "aria-label",
        `${CHALLENGES.find((item) => item.id === id)!.label} : ${met ? "réussi" : "à faire"}`,
      );
    }
    const salon = hasSalon(state.document.floor),
      basin = hasBasin(state.document.floor),
      town = state.document.floor === "town";
    where.textContent = town
      ? "Incarne la mascotte pour explorer la mini-ville."
      : !salon
        ? "Les défis se jouent dans le salon et la mini-ville."
        : !basin && !done.has("plunge")
          ? "Pour plonger, ajoute le bassin au salon."
          : "Incarne la mascotte : flèches ou ZQSD.";
    goSalon.hidden = salon;
    goTown.hidden = town;
    addBasin.hidden = !salon || basin || done.has("plunge");
    const busy = state.simulation.status === "busy" || !!state.presentation.transaction;
    goSalon.disabled = goTown.disabled = addBasin.disabled = busy || state.document.engine !== "hybrid";
    reset.hidden = done.size === 0;
  }
  return { element, render };
}
