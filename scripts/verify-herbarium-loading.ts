import { createVillageDocument } from "../src/app/scene.ts";
import {
  HerbariumPlacementClient,
  type HerbariumPlacementWorker,
  type HerbariumPlacementRequest,
  type HerbariumPlacementReply,
} from "../src/services/herbarium-placement-client.ts";

let assertions = 0;
function assert(ok: unknown, message: string): void {
  assertions++;
  if (!ok) throw Error(message);
}
class ControlledWorker implements HerbariumPlacementWorker {
  onmessage: HerbariumPlacementWorker["onmessage"] = null;
  onerror: HerbariumPlacementWorker["onerror"] = null;
  onmessageerror: HerbariumPlacementWorker["onmessageerror"] = null;
  requests: HerbariumPlacementRequest[] = [];
  terminated = 0;
  postMessage(request: HerbariumPlacementRequest) {
    this.requests.push(structuredClone(request));
  }
  terminate() {
    this.terminated++;
  }
  reply(reply: HerbariumPlacementReply) {
    this.onmessage?.({ data: reply } as MessageEvent<HerbariumPlacementReply>);
  }
}
const doc = createVillageDocument(),
  worker = new ControlledWorker();
let starts = 0;
const client = new HerbariumPlacementClient(() => {
  starts++;
  return worker;
});
assert(starts === 0 && client.status === "idle", "constructing the runtime starts no worker or placement");
const start = performance.now();
client.update(doc);
const blockedMs = performance.now() - start;
assert(blockedMs < 50, `initial request does not compute the grid on the loading thread (${blockedMs.toFixed(1)} ms)`);
assert(
  starts === 1 && worker.requests.length === 1 && client.status === "pending" && !client.leaves.length,
  "loading returns before the planner replies, with no unqualified leaves",
);
let responsive = false;
await new Promise<void>((resolve) =>
  setTimeout(() => {
    responsive = true;
    resolve();
  }, 0),
);
assert(responsive && client.status === "pending", "event loop remains available while planning is pending");
assert(
  !worker.requests[0]!.document.objects.some((o) => o.mascot || o.villager),
  "moving characters are excluded from the worker snapshot",
);
client.update(doc);
client.update({ ...doc, name: "Un autre nom", quality: "eco", light: { ...doc.light, hour: 23 } });
assert(worker.requests.length === 1, "same geometry, names, time and quality reuse the pending request");
const ready = [
  { id: "river" as const, x: 0.33, z: -0.53 },
  { id: "tree" as const, x: -0.63, z: 0.15 },
  { id: "tea" as const, x: 0.13, z: -0.13 },
];
worker.reply({ id: 1, leaves: ready });
assert(client.status === "ready" && client.leaves.length === 3, "qualified leaves become available asynchronously");
client.update(doc);
assert(worker.requests.length === 1, "unchanged geometry reuses the completed placement");

const changed = structuredClone(doc);
changed.objects.push({
  ...doc.objects[0]!,
  id: "blocker",
  mascot: undefined,
  mascotShape: undefined,
  companionId: undefined,
  prop: "block",
  position: [0.33, 0.18, -0.53],
});
client.update(changed);
assert(
  client.status === "pending" && !client.leaves.length,
  "editing solids hides potentially obstructed old leaves immediately",
);
const latest = structuredClone(changed);
latest.objects.at(-1)!.position = [0.13, 0.18, -0.13];
client.update({ ...changed, name: "Intermediate edit" });
client.update(latest);
assert(worker.requests.length === 2, "edits coalesce while one computation is in flight");
worker.reply({ id: 1, leaves: ready });
assert(worker.requests.length === 2 && !client.leaves.length, "a duplicate reply cannot complete another job");
worker.reply({ id: 2, leaves: ready });
assert(
  worker.requests.length === 3 && client.status === "pending" && !client.leaves.length,
  "obsolete result is discarded and the latest edit is dispatched",
);
assert(
  worker.requests[2]!.document.objects.at(-1)!.position[0] === 0.13,
  "only the latest queued geometry reaches the worker",
);
worker.reply({ id: 3, leaves: ready });
assert(client.status === "ready" && client.leaves.length === 3, "latest result is admitted");
const letter = structuredClone(latest);
letter.objects.push({ ...doc.objects[0]!, id: "letter", mascot: undefined, char: "J", position: [0, 0.18, 0] });
client.update(letter);
assert(worker.requests.length === 4, "letter routing costs invalidate the cache too");
const late = worker.onmessage;
client.dispose();
client.dispose();
late?.({ data: { id: 4, leaves: ready } } as MessageEvent<HerbariumPlacementReply>);
client.update(doc);
assert(
  worker.terminated === 1 &&
    !worker.onmessage &&
    !worker.onerror &&
    !worker.onmessageerror &&
    client.status === "idle" &&
    !client.leaves.length,
  "disposal terminates once and rejects late messages and future updates",
);

for (const failure of ["reply", "error", "message"] as const) {
  const failedWorker = new ControlledWorker(),
    retryWorker = new ControlledWorker();
  let factoryCalls = 0;
  const failed = new HerbariumPlacementClient(() => (++factoryCalls === 1 ? failedWorker : retryWorker));
  failed.update(doc);
  if (failure === "reply") failedWorker.reply({ id: 1, error: "No walkable land" });
  else if (failure === "error") failedWorker.onerror?.({ preventDefault() {} } as ErrorEvent);
  else failedWorker.onmessageerror?.({} as MessageEvent);
  assert(
    failed.status === "error" && !failed.leaves.length && failedWorker.terminated === 1,
    `${failure} failure leaves the rest of the runtime usable and releases the worker`,
  );
  failed.update(doc);
  assert(factoryCalls === 1, "rendering unchanged geometry never starts an infinite retry or synchronous fallback");
  failed.update(changed);
  retryWorker.reply({ id: 2, leaves: ready });
  assert(failed.status === "ready" && failed.leaves.length === 3, "a new geometry can recover with a fresh worker");
  failed.dispose();
}
const unavailable = new HerbariumPlacementClient(() => {
  throw Error("Worker unavailable");
});
unavailable.update(doc);
assert(
  unavailable.status === "error" && !unavailable.leaves.length,
  "worker construction failure never runs expensive placement on the main thread",
);
unavailable.dispose();
const postFailure = new ControlledWorker();
postFailure.postMessage = () => {
  throw Error("Cannot clone");
};
const cannotSend = new HerbariumPlacementClient(() => postFailure);
cannotSend.update(doc);
assert(cannotSend.status === "error" && postFailure.terminated === 1, "postMessage failure is contained and released");
cannotSend.dispose();
const crowded = structuredClone(doc);
crowded.objects = [
  doc.objects[0]!,
  ...Array.from({ length: 127 }, (_, i) => ({ ...changed.objects.at(-1)!, id: `prop-${i}` })),
];
const crowdedWorker = new ControlledWorker(),
  crowdedClient = new HerbariumPlacementClient(() => crowdedWorker),
  crowdedStart = performance.now();
crowdedClient.update(crowded);
const crowdedMs = performance.now() - crowdedStart;
assert(
  crowdedMs < 50 && crowdedWorker.requests[0]!.document.objects.length === 127,
  "a maximum-size composition also hands off geometry without computing the grid",
);
crowdedClient.dispose();
const winterWorker = new ControlledWorker(),
  winterClient = new HerbariumPlacementClient(() => winterWorker, "frost");
winterClient.update(doc);
assert(
  winterWorker.requests[0]?.walk === "frost" && winterClient.status === "pending",
  "the winter walk also requests its own planner off the loading thread",
);
winterWorker.reply({
  id: 1,
  leaves: [
    { id: "bakery", x: 0, z: 0 },
    { id: "tea", x: 0.1, z: 0.1 },
  ],
});
assert(
  winterClient.leaves[0]?.id === "bakery" && winterClient.status === "ready",
  "winter replies retain facade identities instead of praliné leaf ids",
);
winterClient.dispose();
assert(winterWorker.terminated === 1, "winter planner is released too");
console.log(
  `verify-herbarium-loading: ${assertions} assertions passed; main-thread requests ${blockedMs.toFixed(2)} ms / ${crowdedMs.toFixed(2)} ms (128 objects)`,
);
