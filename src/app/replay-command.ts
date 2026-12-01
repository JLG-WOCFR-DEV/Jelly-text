import type { RecordedCommandIntent } from "../services/recording.ts";
import { createJellyApp } from "./controller.ts";
import { clone, validateScene } from "./scene.ts";
import type { AppCommand, JellyApp, JellyRuntimeAdapter, SceneDocument } from "./types.ts";

const REPLAYABLE_COMMANDS = new Set<AppCommand["type"]>([
  "addText",
  "applyText",
  "addBlob",
  "setMascotShape",
  "select",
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
  "setPaused",
  "moveObjects",
  "syncGrafts",
  "alignSelection",
  "recenter",
  "reset",
  "loadScene",
  "renameScene",
]);

export class ReplayCommandError extends Error {
  readonly code: "invalid-command" | "missing-target" | "command-refused";
  readonly targets: readonly string[];
  constructor(code: ReplayCommandError["code"], message: string, targets: readonly string[] = []) {
    super(message);
    this.name = "ReplayCommandError";
    this.code = code;
    this.targets = [...targets];
  }
}

function validateTargets(ids: unknown, document: Readonly<SceneDocument>): string[] {
  if (
    !Array.isArray(ids) ||
    ids.length > 128 ||
    ids.some((id) => typeof id !== "string" || !id || id.length > 256) ||
    new Set(ids).size !== ids.length
  )
    throw new ReplayCommandError("invalid-command", "La sélection enregistrée est invalide.");
  const missing = ids.filter((id) => !document.objects.some((object) => object.id === id));
  if (missing.length)
    throw new ReplayCommandError(
      "missing-target",
      `Cible enregistrée introuvable : ${missing.join(", ")}. La commande n’a pas été appliquée.`,
      missing,
    );
  return [...ids];
}

/** Capture BEFORE the runtime mutates the document. Null means an actual no-op. */
export function captureRecordedCommand(
  command: AppCommand,
  before: { document: Readonly<SceneDocument>; selection: readonly string[]; nextDocument?: Readonly<SceneDocument> },
): RecordedCommandIntent | null {
  if (!command || !REPLAYABLE_COMMANDS.has(command.type))
    throw new ReplayCommandError(
      "invalid-command",
      "Cette commande ne peut pas être enregistrée comme une édition du document.",
    );
  let selection = validateTargets(before.selection, before.document);
  if (command.type === "deleteSelection" && selection.length === 0)
    selection = before.document.objects
      .filter((object) => object.char !== "blob")
      .slice(-1)
      .map((object) => object.id);
  if (command.type === "recenter" && selection.length === 0)
    selection = before.document.objects.map((object) => object.id);
  if ((command.type === "deleteSelection" || command.type === "recenter") && selection.length === 0) return null;
  // Optional undefined properties are omitted; the app validated command values before this boundary.
  // Interactive Reset may refer to a baseline older than the start of this clip.
  // Record its actual validated target rather than guessing it from clip.scene.
  if (command.type === "reset" && !before.nextDocument)
    throw new ReplayCommandError("invalid-command", "La cible du reset doit être fournie avant son application.");
  const replayCommand: AppCommand =
    command.type === "reset" ? { type: "loadScene", scene: validateScene(before.nextDocument) } : command;
  const portable = JSON.parse(JSON.stringify(replayCommand)) as RecordedCommandIntent["command"];
  return { type: "command", command: portable, selection };
}

/** Apply through the public facade only. Legacy v1 intents inherit current replay selection. */
export async function applyRecordedDocumentCommand(
  app: JellyApp,
  intent: RecordedCommandIntent,
): Promise<Readonly<SceneDocument>> {
  if (
    !intent ||
    intent.type !== "command" ||
    !intent.command ||
    !REPLAYABLE_COMMANDS.has(intent.command.type as AppCommand["type"])
  )
    throw new ReplayCommandError("invalid-command", "Commande de clip inconnue ou non rejouable.");
  const before = app.getState();
  const selection =
    intent.selection === undefined
      ? [...before.presentation.selection]
      : validateTargets(intent.selection, before.document);
  const command = clone(intent.command) as AppCommand;
  if (command.type === "select") validateTargets(command.ids, before.document);
  if (command.type === "moveObjects" && Array.isArray(command.positions))
    validateTargets(
      command.positions.map((position) => position?.id),
      before.document,
    );
  if (command.type === "syncGrafts" && Array.isArray(command.grafts))
    validateTargets(
      command.grafts.flatMap((item) => [item?.id, item?.host]),
      before.document,
    );
  const selected = await app.dispatch({ type: "select", ids: selection });
  if (!selected.ok) throw new ReplayCommandError("command-refused", selected.message);
  const result = await app.dispatch(command);
  if (!result.ok) {
    await app.dispatch({ type: "select", ids: before.presentation.selection });
    throw new ReplayCommandError("command-refused", result.message);
  }
  return app.getState().document;
}

/** Keep ONE facade for a whole prepared clip: selection, IDs and Reset baseline persist. */
export function createDocumentCommandReplay(adapter: JellyRuntimeAdapter, initialDocument: SceneDocument) {
  const app = createJellyApp(adapter, initialDocument);
  return { app, apply: (intent: RecordedCommandIntent) => applyRecordedDocumentCommand(app, intent) };
}

/** Independent active-simulation clock. Scene resets never reset clip timestamps. */
export class RecordingTimeline {
  private elapsed = 0;
  get elapsedMs(): number {
    return this.elapsed;
  }
  get complete(): boolean {
    return this.elapsed >= 120_000;
  }
  advance(seconds: number): number {
    if (!Number.isFinite(seconds) || seconds < 0)
      throw new Error("L’avancement de l’enregistrement doit être une durée positive finie.");
    this.elapsed = Math.min(120_000, this.elapsed + seconds * 1000);
    return this.elapsed;
  }
}
