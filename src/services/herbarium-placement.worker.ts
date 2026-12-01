import { HerbariumPlacement, WalkPlacement } from "#world/herbarium-placement.ts";
import { FROST_APPROACHES } from "#sim/frost.ts";
import type { HerbariumPlacementRequest, HerbariumPlacementReply } from "./herbarium-placement-client.ts";

const scope = self as unknown as {
  onmessage: (event: MessageEvent<HerbariumPlacementRequest>) => void;
  postMessage: (reply: HerbariumPlacementReply) => void;
};
const planner = new HerbariumPlacement();
const frost = new WalkPlacement(FROST_APPROACHES);
scope.onmessage = ({ data }) => {
  try {
    scope.postMessage({ id: data.id, leaves: (data.walk === "frost" ? frost : planner).resolve(data.document) });
  } catch (error) {
    scope.postMessage({ id: data.id, error: error instanceof Error ? error.message : "Placement indisponible." });
  }
};
