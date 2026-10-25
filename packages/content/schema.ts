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
  /** Installable furniture: collision envelope and footprint multiplier. */
  decor: Schema.optionalKey(Schema.Struct({collision: Schema.Literals(["block", "ramp", "post"]), size: Schema.Number})),
});
export type Item = typeof Item.Type;
export const Items = Schema.Array(Item);

/** Recipe id → ingredient id → quantity. Key order is the workshop order. */
export const Recipes = Schema.Record(Schema.String, Schema.Record(Schema.String, Schema.Number));
export type Recipes = typeof Recipes.Type;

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
  /** Base lines; each is said with every dialogue ending. */
  lines: Schema.Array(Schema.String),
});
export type Villager = typeof Villager.Type;
export const Villagers = Schema.Array(Villager);

export const Dialogue = Schema.Struct({endings: Schema.Array(Schema.String)});
export type Dialogue = typeof Dialogue.Type;
