// Shapes of the content files. Tests decode every file with these schemas; the game imports only their types,
// so effect/Schema stays out of the bundle while the content is static.
import * as Schema from "effect/Schema";

export const Item = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  description: Schema.String,
  /** Portrait and pickup tint, for the four everyday finds. */
  color: Schema.optionalKey(Schema.String),
  /** Pâtisserie counter price, in pépites. */
  sell: Schema.optionalKey(Schema.Number),
  /** Boulangerie price, in pépites. */
  buy: Schema.optionalKey(Schema.Number),
  /** Tools only: the uses one tool gives before it breaks (phase 3, lot 9). */
  durability: Schema.optionalKey(Schema.Number),
  /** Installable furniture: collision envelope and footprint multiplier. */
  decor: Schema.optionalKey(Schema.Struct({collision: Schema.Literals(["block", "ramp", "post"]), size: Schema.Number})),
});
export type Item = typeof Item.Type;
export const Items = Schema.Array(Item);

/** Recipe id → ingredient id → quantity. Key order is the workshop order. */
export const Recipes = Schema.Record(Schema.String, Schema.Record(Schema.String, Schema.Number));
export type Recipes = typeof Recipes.Type;

const line = Schema.String.check(Schema.isTrimmed(), Schema.isMinLength(20), Schema.isMaxLength(130));
const lines = (count: number) => Schema.Array(line).check(Schema.isMinLength(count), Schema.isMaxLength(count));
const fourLines = lines(4);
const sixLines = lines(6);
const VillagerLines = Schema.Struct({
  everyday: lines(28),
  hour: Schema.Struct({morning: sixLines, afternoon: sixLines, evening: sixLines, night: sixLines}),
  season: Schema.Struct({strawberry: fourLines, lemon: fourLines, praline: fourLines, frost: fourLines}),
  weather: Schema.Struct({rain: fourLines, dry: fourLines}),
  friends: fourLines,
});

export const Villager = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  /** A `MascotShape` and a `FlavorName`; cross-checked against the engine lists in verify-content. */
  shape: Schema.String,
  flavor: Schema.String,
  house: Schema.String,
  personality: Schema.String,
  /** The gift that earns a second heart. */
  likes: Schema.String,
  lines: VillagerLines,
});
export type Villager = typeof Villager.Type;
export const Villagers = Schema.Array(Villager);

/** Where a creature is found; `verify-content` checks each kind keeps to its own places. */
export const CRITTER_PLACES = ["river", "mouth", "sea", "meadow", "tree", "water", "beach", "plateau", "town", "ground"] as const;
export const Critter = Schema.Struct({
  id: Schema.String,
  kind: Schema.Literals(["fish", "bug", "fossil", "shell"]),
  name: Schema.String,
  description: Schema.String,
  place: Schema.Literals(CRITTER_PLACES),
  /** Months it shows, 1 to 12; absent: all year. */
  months: Schema.optionalKey(Schema.Array(Schema.Number)),
  /** Village hours [from, to), wrapping past midnight when from > to; absent: all day. */
  hours: Schema.optionalKey(Schema.Array(Schema.Tuple([Schema.Number, Schema.Number]))),
  /** 1 (common) to 5 (very rare): the weight of each draw. */
  rarity: Schema.Number,
  /** Fish only: the shadow seen in the water, 1 (tiny) to 6 (huge). */
  shadow: Schema.optionalKey(Schema.Number),
  /** Bug only: seen in flight or resting; absent, bugs of the water fly and the others rest. */
  pose: Schema.optionalKey(Schema.Literals(["flying", "resting"])),
  /** Pâtisserie counter price, in pépites. */
  sell: Schema.Number,
});
export type Critter = typeof Critter.Type;
export const Critters = Schema.Array(Critter);

/** The confectioner's garden (plan 019, phase 3, lot 8): three plants, their colours and what two colours give together. */
export const Flowers = Schema.Struct({
  species: Schema.Array(Schema.Struct({id: Schema.String, name: Schema.String, description: Schema.String})),
  /** `name` agrees with the plants' names, all feminine; `buy` marks the colours the shop sells. */
  colours: Schema.Array(Schema.Struct({id: Schema.String, name: Schema.String, tint: Schema.String, sell: Schema.Number, buy: Schema.optionalKey(Schema.Number)})),
  /** Two blooming neighbours of these colours give `child` `chance` times in a hundred, else one of their own colours. */
  crosses: Schema.Array(Schema.Struct({parents: Schema.Tuple([Schema.String, Schema.String]), child: Schema.String, chance: Schema.Number})),
});
export type Flowers = typeof Flowers.Type;

/** The Bonbonthèque-museum (plan 019, phase 3, lot 6): who keeps it, what they say, and one room per family. */
const Families = <S extends Schema.Top>(value: S) => Schema.Struct({fish: value, bug: value, fossil: value});
export const Museum = Schema.Struct({
  curator: Schema.String,
  /** The town building whose door opens on the museum. */
  building: Schema.String,
  greeting: Schema.Array(Schema.String),
  /** `{name}`: the species; `{names}`: several, joined. */
  assessed: Schema.String,
  assessedMany: Schema.String,
  nothing: Schema.String,
  thanks: Families(Schema.String),
  complete: Families(Schema.String),
  rooms: Schema.Array(Schema.Struct({kind: Schema.Literals(["fish", "bug", "fossil"]), name: Schema.String, description: Schema.String})),
});
export type Museum = typeof Museum.Type;
