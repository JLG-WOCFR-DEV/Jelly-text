// Plan 019, phase 3, lot 1: the creature tables, and a simulated year in which a scripted player finds every species.
import {
  CRITTERS,
  KIND_PLACES,
  buriedFossils,
  drawCritter,
  inHour,
  inMonth,
  monthOf,
  present,
  type Critter,
  type CritterKind,
} from "#sim/critters.ts";
import { hash } from "#sim/clock.ts";

let assertions = 0;
const assert = (value: unknown, message: string) => {
  assertions++;
  if (!value) throw new Error(message);
};
const count = (kind: CritterKind) => CRITTERS.filter((c) => c.kind === kind).length;
assert(
  count("fish") >= 30 && count("bug") >= 30 && count("fossil") >= 20,
  `il faut au moins 30 poissons, 30 insectes et 20 fossiles (${count("fish")}, ${count("bug")}, ${count("fossil")})`,
);
assert(count("shell") >= 6, "trop peu de coquillages");

// Every hour of every month, the sea and the river have something to catch, and some bug is out somewhere.
for (let month = 1; month <= 12; month++) {
  const day = `2027-${String(month).padStart(2, "0")}-15`;
  for (let hour = 0; hour < 24; hour++) {
    assert(present("fish", "sea", day, hour).length >= 2, `mer vide en ${month} à ${hour} h`);
    assert(present("fish", "river", day, hour).length >= 1, `rivière vide en ${month} à ${hour} h`);
    assert(present("fish", "mouth", day, hour).length >= 1, `embouchure vide en ${month} à ${hour} h`);
    assert(
      KIND_PLACES.bug.some((place) => present("bug", place, day, hour).length),
      `aucun insecte en ${month} à ${hour} h`,
    );
    assert(present("shell", "beach", day, hour).length >= 3, `plage sans coquillage en ${month}`);
  }
  // Each new season changes the catch: at least four fish and four bugs come or go.
  if (month % 3 === 2) {
    const next = `2027-${String(month + 1).padStart(2, "0")}-15`,
      ids = (d: string, kind: CritterKind) =>
        new Set(CRITTERS.filter((c) => c.kind === kind && inMonth(c, monthOf(d))).map((c) => c.id));
    for (const kind of ["fish", "bug"] as const) {
      const a = ids(day, kind),
        b = ids(next, kind);
      assert(
        [...a].filter((id) => !b.has(id)).length + [...b].filter((id) => !a.has(id)).length >= 4,
        `${kind} : presque rien ne change entre ${month} et ${month + 1}`,
      );
    }
  }
}
assert(
  inHour({ hours: [[21, 4]] }, 23) &&
    inHour({ hours: [[21, 4]] }, 3) &&
    !inHour({ hours: [[21, 4]] }, 12) &&
    inHour({ hours: [[4, 21]] }, 4) &&
    !inHour({ hours: [[4, 21]] }, 21),
  "heures qui passent minuit",
);

// Draws are seeded, weighted, and only ever return a species that is out.
for (let n = 0; n < 200; n++) {
  const day = `2027-${String((n % 12) + 1).padStart(2, "0")}-${String((n % 28) + 1).padStart(2, "0")}`,
    hour = n % 24,
    place = KIND_PLACES.fish[n % 3]!;
  const a = drawCritter("fish", place, day, hour, `k${n}`);
  assert(a && a === drawCritter("fish", place, day, hour, `k${n}`), "tirage non déterministe");
  assert(
    a!.place === place && inMonth(a!, monthOf(day)) && inHour(a!, hour),
    `${a!.id} tiré hors de sa saison, son heure ou son lieu`,
  );
}
const tally = new Map<string, number>();
for (let n = 0; n < 20000; n++) {
  const c = drawCritter("fish", "sea", "2027-08-10", 23, `w${n}`)!;
  tally.set(c.id, (tally.get(c.id) ?? 0) + 1);
}
assert(
  (tally.get("berlingot-sardine") ?? 0) > (tally.get("cola-shark") ?? 0) * 10,
  "la rareté ne pèse pas sur le tirage",
);
assert((tally.get("cola-shark") ?? 0) > 0, "le requin au cola n'est jamais tiré la nuit d'août");
const fossils = buriedFossils("2027-03-03");
assert(
  fossils.length === 4 && new Set(fossils).size === 4 && fossils.every((f) => f.kind === "fossil"),
  "quatre fossiles distincts par jour",
);
assert(
  buriedFossils("2027-03-03")
    .map((f) => f.id)
    .join() === fossils.map((f) => f.id).join(),
  "les fossiles du jour ne changent pas",
);

// A year of play: each day the player casts twenty lines, swings the net twenty times, digs the four
// fossils and picks three shells. They go after species still missing, at their place and hours, as a
// player reading the encyclopedia would. The rarest species must still turn up before the year ends.
const found = new Map<string, string>(),
  pick = <T>(list: readonly T[], seed: string) => list[hash(seed) % list.length]!;
const hoursOf = (c: Critter) => Array.from({ length: 24 }, (_, h) => h).filter((h) => inHour(c, h));
const day0 = Date.UTC(2027, 0, 1),
  completed: Partial<Record<CritterKind, string>> = {};
for (let d = 0; d < 365; d++) {
  const day = new Date(day0 + d * 86400000).toISOString().slice(0, 10),
    month = monthOf(day);
  const note = (c: Critter | null) => {
    if (c && !found.has(c.id)) found.set(c.id, day);
  };
  for (const kind of ["fish", "bug"] as const)
    for (let n = 0; n < 20; n++) {
      const missing = CRITTERS.filter((c) => c.kind === kind && !found.has(c.id) && inMonth(c, month));
      const target = missing.length
        ? pick(missing, `${day}:${kind}:target:${n}`)
        : pick(
            CRITTERS.filter((c) => c.kind === kind),
            `${day}:${kind}:any:${n}`,
          );
      note(drawCritter(kind, target.place, day, pick(hoursOf(target), `${day}:${kind}:hour:${n}`), `play:${n}`));
    }
  for (const fossil of buriedFossils(day)) note(fossil);
  for (let n = 0; n < 3; n++) note(drawCritter("shell", "beach", day, 7 + n * 4, `shell:${n}`));
  for (const kind of ["fish", "bug", "fossil", "shell"] as const)
    if (!completed[kind] && CRITTERS.every((c) => c.kind !== kind || found.has(c.id))) completed[kind] = day;
}
const unfound = CRITTERS.filter((c) => !found.has(c.id)).map((c) => c.id);
assert(!unfound.length, `introuvables en un an : ${unfound.join(", ")}`);
// Rarity still matters: no family is complete in the first month.
assert(
  Object.values(completed).every((day) => day! > "2027-01-31"),
  "une famille se complète dès janvier : la table est trop facile",
);

console.log(
  `verify-critters: ${assertions} assertions passed · poissons ${completed.fish}, insectes ${completed.bug}, fossiles ${completed.fossil}, coquillages ${completed.shell}`,
);
