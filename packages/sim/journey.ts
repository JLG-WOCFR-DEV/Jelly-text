import { sellPrice } from "./economy.ts";
import { countItem, putItem } from "./items.ts";
import { donatable, exhibitOf, roomComplete } from "./museum.ts";
import type { VillageState } from "./store.ts";
import { holdTool } from "./tools.ts";

const STEPS = ["gather", "sell", "rod", "fish", "donate", "done"] as const;
export type JourneyStep = typeof STEPS[number];
export type Journey = { version: 1; step: JourneyStep };
export const initialJourney = (): Journey => ({ version: 1, step: "gather" });

export function validateJourney(raw: unknown): Journey | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const journey = raw as Journey;
  if (journey.version === 1 && STEPS.includes(journey.step)) return { version: 1, step: journey.step };
}

/** Show recovery steps without rewinding the saved milestones. */
export function journeyStep(state: Readonly<VillageState>): JourneyStep | undefined {
  const step = state.journey?.step;
  if (step === "sell" && !state.pockets.some(p => sellPrice(state.day, p.item) > 0)) return "gather";
  if (step !== "fish" && step !== "donate") return step;
  if (step === "donate" && donatable(state).some(item => exhibitOf(item) === "fish")) return "donate";
  return countItem(state, "rod") ? "fish" : "rod";
}

export function recordJourneyPickup(state: VillageState, item: string): void {
  if (state.journey?.step === "gather" && sellPrice(state.day, item) > 0) state.journey.step = "sell";
}

export function recordJourneySale(state: VillageState): void {
  if (state.journey?.step === "sell") state.journey.step = "rod";
}

export function receiveJourneyRod(state: VillageState): boolean {
  if (!state.journey || journeyStep(state) !== "rod") return false;
  if (!countItem(state, "rod")) {
    const pockets = putItem(state.pockets, "rod");
    if (!pockets) return false;
    state.pockets = pockets;
    state.collection.rod ??= state.day;
  }
  holdTool(state, "rod");
  if (state.journey.step === "rod") state.journey.step = "fish";
  return true;
}

export function recordJourneyCatch(state: VillageState, item: string): void {
  if (!state.journey || (state.journey.step !== "fish" && state.journey.step !== "donate") || exhibitOf(item) !== "fish") return;
  if (!state.museum.donated[item]) state.journey.step = "donate";
  else if (roomComplete(state, "fish")) state.journey.step = "done";
}

export function recordJourneyDonation(state: VillageState, item: string): void {
  if (state.journey?.step === "donate" && exhibitOf(item) === "fish") state.journey.step = "done";
}
