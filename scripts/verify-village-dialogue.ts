import { LINES, nextLine, talk, acceptRequest, offer, dailyRequests, dailyMail } from "#sim/lines.ts";
import { initialVillage } from "#sim/store.ts";
import { VILLAGERS } from "#sim/residents.ts";
import { grantReward, claimReward } from "#sim/rewards.ts";
import { validateVillage } from "#sim/store.ts";
let assertions = 0;
function assert(v: unknown, m: string) {
  assertions++;
  if (!v) throw Error(m);
}
for (const v of VILLAGERS) {
  const s = initialVillage(new Date(2026, 9, 22, 10)),
    seen = new Set<string>();
  for (let i = 0; i < LINES[v.id].length; i++) seen.add(nextLine(s, v.id, { hour: 10 }));
  assert(seen.size >= 25, `${v.id}: no daily repeats`);
}
const s = initialVillage(new Date(2026, 9, 22, 10));
talk(s, "guimauve");
talk(s, "guimauve");
assert(s.friendship.guimauve === 1, "talk once per day");
assert(acceptRequest(s, "reglisse") && !acceptRequest(s, "reglisse"), "accept once");
s.pockets = [{ item: "berlingot", quantity: 2 }];
const before = JSON.stringify(s);
assert(
  !offer(s, "reglisse", "berlingot").ok && JSON.stringify(s) === before,
  "missing request quantity consumes nothing",
);
s.pockets = [{ item: "berlingot", quantity: 3 }];
assert(
  offer(s, "reglisse", "berlingot").request && s.nuggets === 60 && s.requests.reglisse === 2,
  "request rewards once",
);
assert(!offer(s, "reglisse", "berlingot").ok, "no repeated reward");
assert(JSON.stringify(dailyRequests(s.day)) === JSON.stringify(dailyRequests(s.day)), "seeded requests");
dailyMail(s);
dailyMail(s);
assert(s.mail.length === 1, "one letter per day");
s.day = "2026-10-23";
dailyMail(s);
assert(s.mail.length === 2, "next day letter");
const friend = initialVillage(new Date(2026, 9, 22, 10));
friend.friendship.guimauve = 2;
talk(friend, "guimauve");
assert(friend.recipes.includes("flower"), "third heart gives recipe");
friend.friendship.guimauve = 4;
friend.pockets = [{ item: "sugar", quantity: 1 }];
offer(friend, "guimauve", "sugar");
assert(friend.friendship.guimauve === 5 && friend.pockets.some((p) => p.item === "photo"), "fifth heart gives photo");
friend.pockets = Array.from({ length: 20 }, (_, i) => ({ item: `full-${i}`, quantity: 10 }));
grantReward(friend, "photo");
assert(friend.pending[0]?.item === "photo" && !claimReward(friend, 0), "full bag retains mailbox reward");
friend.pockets.pop();
assert(claimReward(friend, 0) && !friend.pending.length, "claim once after freeing a slot");
const legacy = structuredClone(friend) as Partial<typeof friend>;
delete legacy.pending;
assert(validateVillage(legacy, new Date()).pending.length === 0, "older version-one saves migrate pending rewards");
for (const context of [
  { hour: 8 },
  { hour: 19 },
  { hour: 23 },
  { hour: 12, recent: "une plume" },
  { hour: 12, event: "Marché" },
  { hour: 12, wet: true },
  { hour: 12, chimera: true },
])
  assert(nextLine(initialVillage(new Date(2026, 9, 22, 10)), "guimauve", context).length > 15, "context line");
console.log(`verify-village-dialogue: ${assertions} assertions passed`);
