import { dayEvents, rainEnabled } from "#sim/events.ts";
import { outsideResidents, residentBudget } from "#sim/schedule.ts";
import { shopStock } from "#sim/economy.ts";
import { TownNight } from "../src/graphics/town-night.ts";
import { VillageAmbience } from "../src/services/village-ambience.ts";
let assertions = 0;
const assert = (v: unknown, m: string) => {
  assertions++;
  if (!v) throw Error(m);
};
let rain = 0,
  festivals = 0;
for (let n = 0; n < 365; n++) {
  const d = new Date(2026, 0, 1 + n, 12),
    day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`,
    e = dayEvents(day);
  assert(JSON.stringify(e) === JSON.stringify(dayEvents(day)), "deterministic events");
  assert(e.market === (d.getDay() === 0) && (!e.contest || d.getDay() === 6), "weekday events");
  assert(!rainEnabled(day, true, false) && !rainEnabled(day, false, true), "rain suppressed in eco and reduced motion");
  if (e.rain) rain++;
  if (e.festival) {
    festivals++;
    assert(
      outsideResidents(day, 23).length === residentBudget() &&
        outsideResidents(day, 23, true).length === residentBudget(true),
      "festival brings the whole budget out",
    );
  }
  if (e.market) assert(shopStock(day).length === 7, "market adds two objects");
}
assert(rain >= 20 && rain <= 60 && festivals >= 35 && festivals <= 75, "sparse annual weather and festivals");
const night = new TownNight();
night.setNight(1);
assert(night.targets().length === 45, "normal swarm");
night.setFestival(true);
assert(night.targets().length === 90, "festival doubles the swarm");
night.setEco(true);
assert(night.targets().length === 15, "eco suppresses festival density");
night.dispose();
const ambience = new VillageAmbience();
let notes = 0;
ambience.update(0, 10, 0, true, () => notes++);
ambience.update(4, 10, 0.05, false, () => notes++);
assert(notes === 0, "muted or inactive ambience silent");
ambience.update(8, 10, 0.05, true, () => notes++);
ambience.update(8.1, 10, 0.05, true, () => notes++);
assert(notes === 1, "synthesized phrase respects its cadence");
console.log(JSON.stringify({ kind: "village-events", assertions, rain, festivals }));
