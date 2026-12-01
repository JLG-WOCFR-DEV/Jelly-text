import type { FlavorName } from "../flavors.ts";
import type { VillagerId } from "#sim/residents.ts";
import type { DecorItemId } from "#sim/catalogue.ts";
import type { MascotShape } from "../sdf/mascot-shapes.ts";
export type { MascotShape } from "../sdf/mascot-shapes.ts";

import type { WaveMode } from "../physics/wave-machine.ts";
export type { WaveMode } from "../physics/wave-machine.ts";

export type EngineMode = "hybrid" | "volumetric";
export type QualityMode = "auto" | "eco" | "balanced" | "high";
export type FusionMode = "off" | "contact" | "slow";
export type RecipeId = "bonbon" | "jelly" | "slime" | "syrup";
export type LightPreset = "soft" | "side" | "back" | "custom";
export type FloorKind = "ceramic" | "wood" | "plain" | "salon" | "pool" | "salon-pool" | "candy" | "town";
export type ObjectId = string;
export type InteractionMode = "move" | "deform" | "explore";
export type PropKind = "block" | "ramp" | "post";
export type TransactionId = string;
export type Vec3 = [number, number, number];
export type MaterialParameters = {
  softness: number;
  adhesion: number;
  melt: number;
  preserveLetters: number;
};
export type GeometryParameters = {
  size: number;
  spacing: number;
  thickness: number;
  roundness: number;
};
export type ParameterId = keyof MaterialParameters | keyof GeometryParameters;

export type EatenLetter = { char: string; flavor: FlavorName };
/** A mascot keeps this many swallowed letters; older ones dissolve. */
export const MAX_EATEN = 6;

export type GraftSeat = readonly [number, number, number, number];
export type Graft = { host: ObjectId; seat: GraftSeat };
export interface SceneObject {
  id: ObjectId;
  char: string;
  mascot?: true;
  /** Stable, deterministic identity; private visit history lives outside the scene. */
  companionId?: string;
  villager?: VillagerId;
  mascotShape?: MascotShape;
  /** Mascot only: letters it has swallowed, oldest first, shown inside the gel. */
  eaten?: readonly EatenLetter[];
  prop?: PropKind;
  decorItem?: DecorItemId;
  /** Chimera: this letter or drop is part of a mascot, seated in its yaw frame (x, y, z metres, yaw radians). */
  graftedTo?: Graft;
  flavor: FlavorName;
  recipeId: RecipeId | "custom";
  position: Vec3;
  geometry: GeometryParameters;
  parameters: MaterialParameters;
}

/** Recipe/starting configuration. Physics frames never rewrite this object. */
export interface SceneDocument {
  format: "jelly-text";
  version: 1;
  name: string;
  text: string;
  objects: SceneObject[];
  nextObjectId: number;
  cursorX: number;
  engine: EngineMode;
  quality: QualityMode;
  fusionMode: FusionMode;
  defaults: {
    flavor: FlavorName;
    recipeId: RecipeId | "custom";
    geometry: GeometryParameters;
    parameters: MaterialParameters;
  };
  /** `hour` (0–24): time of day; absent, the decor keeps its studio light. */
  light: { preset: LightPreset; azimuth: number; elevation: number; intensity: number; hour?: number };
  floor: FloorKind;
  waveMachine?: { mode: WaveMode };
  camera: { position: Vec3; target: Vec3 };
  labProfile: "light" | "standard" | "extended";
}

export interface SimulationState {
  paused: boolean;
  time: number;
  status: "ready" | "running" | "paused" | "busy" | "error";
  error: string | null;
}

export type FailureCode =
  | "invalid-value"
  | "unavailable"
  | "limit-reached"
  | "restart-required"
  | "recoverable-error"
  | "busy";
export type CommandResult =
  | { ok: true; data?: unknown }
  | { ok: false; code: FailureCode; message: string; details?: unknown };

export interface AppState {
  document: SceneDocument;
  simulation: SimulationState;
  presentation: {
    selection: ObjectId[];
    panel: string | null;
    operation: AppCommand["type"] | null;
    transaction: { id: TransactionId; label: string } | null;
    message: string | null;
  };
  history: { canUndo: boolean; canRedo: boolean; undoLabel: string | null; redoLabel: string | null };
  revision: number;
}

export interface ParameterDefinition {
  id: ParameterId;
  label: string;
  category: "Matière" | "Fusion" | "Composition";
  type: "number";
  min: number;
  max: number;
  step: number;
  defaultValue: number;
  unit?: string;
  engines: readonly EngineMode[];
  application: "immediate" | "restart";
  selection: boolean;
  description: string;
}

export interface RecipeDefinition {
  id: RecipeId;
  label: string;
  description: string;
  engines: readonly EngineMode[];
  parameters: Readonly<MaterialParameters>;
}

export type AppCommand =
  | { type: "addText"; text: string }
  | { type: "applyText"; text: string }
  | {
      type: "addBlob";
      mascot?: boolean;
      mascotShape?: MascotShape;
      prop?: PropKind;
      decorItem?: DecorItemId;
      position?: Vec3;
    }
  | { type: "setMascotShape"; shape: MascotShape }
  | { type: "select"; ids: readonly ObjectId[] }
  | { type: "deleteSelection" }
  | { type: "swallowLetter"; mascotId: ObjectId; letterId: ObjectId }
  | { type: "duplicateSelection" }
  | { type: "setColor"; flavor: FlavorName }
  | { type: "applyRecipe"; recipeId: RecipeId; restart?: boolean }
  | { type: "setParameter"; id: ParameterId; value: number; restart?: boolean }
  | { type: "setFusionMode"; mode: FusionMode }
  | { type: "setQuality"; quality: QualityMode }
  | { type: "setEngine"; engine: EngineMode; restart?: boolean }
  | { type: "setLabProfile"; profile: SceneDocument["labProfile"]; restart?: boolean }
  | { type: "setLight"; value: Partial<SceneDocument["light"]> }
  | { type: "setFloor"; floor: FloorKind }
  | { type: "setWaveMachine"; mode: WaveMode }
  | { type: "setCamera"; position: Vec3; target: Vec3 }
  | { type: "moveObjects"; positions: readonly { id: ObjectId; position: Vec3 }[] }
  /** Records the live chimeras (and positions) in the composition: one undo step. */
  | {
      type: "syncGrafts";
      grafts: readonly ({ id: ObjectId } & Graft)[];
      positions?: readonly { id: ObjectId; position: Vec3 }[];
    }
  | { type: "alignSelection"; axis: "x" | "y" | "z" }
  | { type: "recenter" }
  | { type: "setPaused"; paused: boolean }
  | { type: "frameAll" }
  | { type: "reset" }
  | { type: "undo" }
  | { type: "redo" }
  | { type: "openPanel"; panel: string | null }
  | { type: "dismissMessage" }
  /** `freshHistory`: the scene starts a history of its own that undo cannot cross, like a village imported from a save file. */
  | { type: "loadScene"; scene: unknown; freshHistory?: boolean }
  | { type: "renameScene"; name: string }
  | { type: "exportScene" }
  | RuntimeAction;

export type RuntimeAction =
  | { type: "exportImage"; size: 1080 | 2160; ratio: number }
  | { type: "compare"; scenario: string }
  | { type: "cancelOperation" }
  | { type: "startRecording" }
  | { type: "stopRecording" }
  | { type: "playRecording" }
  | { type: "stopPlayback" }
  | { type: "rewindRecording" }
  | { type: "exportAnimation"; fps: 30 | 60; size: 1080 | 2160 };

export type CommandType = AppCommand["type"];
export interface EngineCapabilities {
  availableEngines: readonly EngineMode[];
  maxObjects: number;
  commands: readonly CommandType[];
  parameterIds: readonly ParameterId[];
  history: boolean;
  physicalCheckpoints: boolean;
}

/** An adapter must either apply the entire change or allow checkpoint rollback. */
export interface JellyRuntimeAdapter {
  getCapabilities(engine: EngineMode): EngineCapabilities;
  captureCheckpoint(): unknown;
  restoreCheckpoint(checkpoint: unknown, document: Readonly<SceneDocument>): void | Promise<void>;
  applyDocument(
    command: AppCommand,
    next: Readonly<SceneDocument>,
    previous: Readonly<SceneDocument>,
  ): CommandResult | void | Promise<CommandResult | void>;
  perform(
    command: RuntimeAction | { type: "frameAll" } | { type: "setPaused"; paused: boolean },
  ): CommandResult | Promise<CommandResult>;
}

export interface JellyApp {
  getState(): Readonly<AppState>;
  subscribe(listener: (state: Readonly<AppState>) => void): () => void;
  dispatch(command: AppCommand): Promise<CommandResult>;
  beginTransaction(label: string): TransactionId;
  commitTransaction(id: TransactionId): Promise<void>;
  cancelTransaction(id: TransactionId): Promise<void>;
  /** Resolves when no command, transaction or long operation remains. */
  whenIdle(): Promise<void>;
  getParameterDefinitions(): readonly ParameterDefinition[];
  getCapabilities(): Readonly<EngineCapabilities>;
}
