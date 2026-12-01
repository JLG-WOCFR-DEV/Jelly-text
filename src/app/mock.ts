import { createJellyApp } from "./controller.ts";
import { PARAMETERS } from "./registry.ts";
import { clone, createDefaultDocument } from "./scene.ts";
import type {
  AppCommand,
  CommandResult,
  CommandType,
  EngineCapabilities,
  EngineMode,
  JellyRuntimeAdapter,
  SceneDocument,
  Vec3,
} from "./types.ts";

const DOCUMENT_COMMANDS: readonly CommandType[] = [
  "addText",
  "applyText",
  "addBlob",
  "setMascotShape",
  "deleteSelection",
  "swallowLetter",
  "duplicateSelection",
  "setColor",
  "applyRecipe",
  "setParameter",
  "setFusionMode",
  "setQuality",
  "setEngine",
  "setLabProfile",
  "setLight",
  "setFloor",
  "setWaveMachine",
  "setCamera",
  "moveObjects",
  "syncGrafts",
  "alignSelection",
  "recenter",
  "setPaused",
  "frameAll",
  "reset",
  "loadScene",
];

export interface MockCheckpoint {
  document: SceneDocument;
  positions: Record<string, Vec3>;
  paused: boolean;
  time: number;
}

/** Data-only adapter for UI work. It intentionally provides no rendered exports or physics. */
export class MockJellyRuntime implements JellyRuntimeAdapter {
  private checkpoint: MockCheckpoint;
  private rejection: CommandResult | null = null;
  readonly applied: AppCommand[] = [];
  readonly availableEngines: readonly EngineMode[];

  constructor(document = createDefaultDocument(), availableEngines: readonly EngineMode[] = ["hybrid"]) {
    this.availableEngines = [...availableEngines];
    this.checkpoint = {
      document: clone(document),
      positions: Object.fromEntries(document.objects.map((object) => [object.id, clone(object.position)])),
      paused: false,
      time: 0,
    };
  }

  getCapabilities(engine: EngineMode): EngineCapabilities {
    return {
      availableEngines: this.availableEngines,
      maxObjects: engine === "volumetric" ? 3 : 128,
      commands: DOCUMENT_COMMANDS,
      parameterIds: PARAMETERS.filter((parameter) => parameter.engines.includes(engine)).map(
        (parameter) => parameter.id,
      ),
      history: engine === "hybrid",
      physicalCheckpoints: true,
    };
  }

  captureCheckpoint(): MockCheckpoint {
    return clone(this.checkpoint);
  }
  restoreCheckpoint(checkpoint: unknown, document: Readonly<SceneDocument>): void {
    this.checkpoint = clone(checkpoint as MockCheckpoint);
    this.checkpoint.document = clone(document);
  }

  applyDocument(
    command: AppCommand,
    next: Readonly<SceneDocument>,
    previous: Readonly<SceneDocument>,
  ): CommandResult | Promise<CommandResult> {
    this.applied.push(clone(command));
    // Deliberately mutates before the injected failure, to exercise service rollback.
    this.checkpoint.document = clone(next);
    for (const object of next.objects) {
      const before = previous.objects.find((item) => item.id === object.id);
      if (!before || before.position.some((coordinate, index) => coordinate !== object.position[index]))
        this.checkpoint.positions[object.id] = clone(object.position);
    }
    for (const id of Object.keys(this.checkpoint.positions))
      if (!next.objects.some((object) => object.id === id)) delete this.checkpoint.positions[id];
    if (["reset", "loadScene", "setEngine", "setLabProfile"].includes(command.type)) {
      this.checkpoint.positions = Object.fromEntries(next.objects.map((object) => [object.id, clone(object.position)]));
      this.checkpoint.time = 0;
    }
    if (this.rejection) {
      const result = this.rejection;
      this.rejection = null;
      return result;
    }
    return { ok: true };
  }

  perform(command: Parameters<JellyRuntimeAdapter["perform"]>[0]): CommandResult | Promise<CommandResult> {
    if (command.type === "setPaused") {
      this.checkpoint.paused = command.paused;
      return { ok: true };
    }
    if (command.type === "frameAll") return { ok: true };
    return {
      ok: false,
      code: "unavailable",
      message: "Le faux moteur ne produit ni images, ni mesures, ni animations.",
    };
  }

  rejectNextApply(message = "Échec simulé de l’adaptateur."): void {
    this.rejection = { ok: false, code: "recoverable-error", message };
  }
  moveForTest(id: string, position: Vec3): void {
    if (!(id in this.checkpoint.positions)) throw new Error("Unknown mock body");
    this.checkpoint.positions[id] = clone(position);
  }
  advanceForTest(seconds: number): void {
    this.checkpoint.time += seconds;
  }
}

export function createMockApp(document = createDefaultDocument()) {
  const adapter = new MockJellyRuntime(document);
  return { app: createJellyApp(adapter, document), adapter };
}
