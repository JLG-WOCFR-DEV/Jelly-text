import { LIGHT_PRESETS, PARAMETERS } from "./registry.ts";
import { isDecorItem } from "#sim/catalogue.ts";
import { isMascotShape } from "../sdf/mascot-shapes.ts";
import { isWelcomeDocument, seatObjectsForFloor } from "./floor-seating.ts";
import { createWelcomeDocument } from "./scene.ts";
import { hasBasin, hasCandy, hasSalon, hasTown } from "./floor.ts";
import {
  allocateObjectId,
  appendText,
  decorObject,
  clone,
  createDefaultDocument,
  decodeScene,
  encodeScene,
  freeze,
  getParameter,
  getRecipe,
  isFlavor,
  MAX_SCENE_OBJECTS,
  parseText,
  validateScene,
} from "./scene.ts";
import {
  MAX_EATEN,
  type AppCommand,
  type AppState,
  type CommandResult,
  type EngineCapabilities,
  type JellyApp,
  type JellyRuntimeAdapter,
  type MaterialParameters,
  type ObjectId,
  type RuntimeAction,
  type SceneDocument,
  type SimulationState,
  type TransactionId,
} from "./types.ts";

type Snapshot = {
  document: SceneDocument;
  initial: SceneDocument;
  selection: ObjectId[];
  simulation: SimulationState;
  checkpoint: unknown;
  welcomeIntact: boolean;
};
type HistoryEntry = { label: string; before: Snapshot; after: Snapshot };
type Transaction = { id: TransactionId; label: string; before: Snapshot; closing: boolean };

const localCommands = new Set(["select", "openPanel", "dismissMessage", "undo", "redo", "exportScene", "renameScene"]);
const actionCommands = new Set([
  "exportImage",
  "compare",
  "cancelOperation",
  "startRecording",
  "stopRecording",
  "playRecording",
  "stopPlayback",
  "rewindRecording",
  "exportAnimation",
]);
const autoFrameCommands = new Set(["addText", "addBlob", "applyText", "setMascotShape"]);
const labels: Partial<Record<AppCommand["type"], string>> = {
  setWaveMachine: "Machine à vagues",
  addText: "Ajouter du texte",
  applyText: "Modifier le texte",
  addBlob: "Ajouter une goutte",
  deleteSelection: "Supprimer",
  swallowLetter: "Avaler une lettre",
  duplicateSelection: "Dupliquer",
  setColor: "Changer la couleur",
  setMascotShape: "Changer la forme du personnage",
  applyRecipe: "Changer la recette",
  setParameter: "Modifier un réglage",
  moveObjects: "Déplacer",
  syncGrafts: "Devenir une chimère",
  alignSelection: "Aligner",
  recenter: "Recentrer",
  reset: "Réinitialiser",
  loadScene: "Charger une scène",
  renameScene: "Renommer la scène",
  setLight: "Changer la lumière",
};
export const TRANSACTION_BUSY_MESSAGE = "Attendre la fin de la commande ou transaction précédente.";
const ok = (data?: unknown): CommandResult => (data === undefined ? { ok: true } : { ok: true, data });
const failure = (
  code: Extract<CommandResult, { ok: false }>["code"],
  message: string,
  details?: unknown,
): CommandResult => ({ ok: false, code, message, ...(details === undefined ? {} : { details }) });
const errorText = (error: unknown) => (error instanceof Error ? error.message : "Une erreur inattendue est survenue.");

export class JellyAppController implements JellyApp {
  private document: SceneDocument;
  private initial: SceneDocument;
  private welcomeIntact = false;
  private selection: ObjectId[] = [];
  private simulation: SimulationState = { paused: false, time: 0, status: "ready", error: null };
  private panel: string | null = null;
  private revision = 0;
  private readonly listeners = new Set<(state: Readonly<AppState>) => void>();
  private readonly undoStack: HistoryEntry[] = [];
  private readonly redoStack: HistoryEntry[] = [];
  private transaction: Transaction | null = null;
  private transactionSequence = 0;
  private objectSequence = 1;
  private queue: Promise<unknown> = Promise.resolve();
  private pending = 0;
  private activeAction: AppCommand["type"] | null = null;
  private actionStarted = false;
  private cancelBeforeStart = false;
  private state!: Readonly<AppState>;
  private readonly adapter: JellyRuntimeAdapter;
  private readonly historyLimit: number;
  private idleWaiters: Array<() => void> = [];

  constructor(adapter: JellyRuntimeAdapter, document = createDefaultDocument(), historyLimit = 60) {
    this.adapter = adapter;
    this.document = validateScene(document);
    this.initial = clone(this.document);
    this.welcomeIntact = isWelcomeDocument(this.document);
    this.objectSequence = this.document.nextObjectId;
    this.historyLimit = Number.isFinite(historyLimit) ? Math.max(1, Math.min(200, Math.floor(historyLimit))) : 60;
    const capabilityError = this.checkDocument(this.document);
    if (capabilityError) throw new Error(capabilityError.message);
    this.publish();
  }

  getState(): Readonly<AppState> {
    return this.state;
  }
  getCapabilities(): Readonly<EngineCapabilities> {
    return freeze(clone(this.adapter.getCapabilities(this.document.engine)));
  }
  getParameterDefinitions() {
    return freeze(clone(PARAMETERS));
  }

  subscribe(listener: (state: Readonly<AppState>) => void): () => void {
    this.listeners.add(listener);
    listener(this.state);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /** Runtime reports meaningful changes, e.g. pause/error or a low-frequency clock. */
  reportSimulation(patch: Partial<SimulationState>): void {
    const next = { ...this.simulation, ...patch };
    if (this.activeAction && this.actionStarted && next.status !== "error") next.status = "busy";
    if (!Number.isFinite(next.time) || next.time < 0) return;
    if (JSON.stringify(next) === JSON.stringify(this.simulation)) return;
    this.simulation = next;
    this.publish();
  }

  private publish(): void {
    const undo = this.undoStack.at(-1);
    const redo = this.redoStack.at(-1);
    const history = this.adapter.getCapabilities(this.document.engine).history;
    this.state = freeze(
      clone({
        document: this.document,
        simulation: this.simulation,
        presentation: {
          selection: this.selection,
          panel: this.panel,
          operation: this.activeAction,
          transaction: this.transaction ? { id: this.transaction.id, label: this.transaction.label } : null,
          message: this.simulation.error,
        },
        history: {
          canUndo: history && !!undo && !this.transaction,
          canRedo: history && !!redo && !this.transaction,
          undoLabel: undo?.label ?? null,
          redoLabel: redo?.label ?? null,
        },
        revision: this.revision,
      }),
    );
    for (const listener of this.listeners) {
      try {
        listener(this.state);
      } catch (error) {
        console.error("JellyApp subscriber failed", error);
      }
    }
  }

  private enqueue<T>(operation: () => Promise<T>): Promise<T> {
    this.pending += 1;
    const work = this.queue.then(operation, operation);
    this.queue = work.catch(() => undefined);
    return work.finally(() => {
      this.pending -= 1;
      this.notifyIdle();
    });
  }

  private isBusy(): boolean {
    return !!this.transaction || this.pending > 0 || !!this.activeAction;
  }

  private notifyIdle(): void {
    if (this.isBusy()) return;
    const waiters = this.idleWaiters;
    this.idleWaiters = [];
    for (const waiter of waiters) waiter();
  }

  whenIdle(): Promise<void> {
    if (!this.isBusy()) return Promise.resolve();
    return new Promise((resolve) => {
      this.idleWaiters.push(resolve);
    });
  }

  dispatch(command: AppCommand): Promise<CommandResult> {
    if (command?.type === "openPanel" || command?.type === "dismissMessage") {
      // Presentation remains responsive while a renderer operation awaits the GPU.
      try {
        return this.execute(clone(command)).catch((error) => failure("recoverable-error", errorText(error)));
      } catch (error) {
        return Promise.resolve(failure("invalid-value", errorText(error)));
      }
    }
    if (command?.type === "setPaused" && this.activeAction === "playRecording") {
      // Playback owns the main queue until it completes. Pause is a transport
      // control, so it must reach the live runner without waiting for completion.
      try {
        return this.execute(clone(command)).catch((error) => failure("recoverable-error", errorText(error)));
      } catch (error) {
        return Promise.resolve(failure("invalid-value", errorText(error)));
      }
    }
    if (command?.type === "cancelOperation" || command?.type === "stopPlayback" || command?.type === "stopRecording") {
      if (!this.getCapabilities().commands.includes(command.type))
        return Promise.resolve(failure("unavailable", "Cette interruption n’est pas disponible."));
      if (this.activeAction && !this.actionStarted && command.type === "cancelOperation") {
        this.cancelBeforeStart = true;
        return Promise.resolve(ok({ cancelled: true }));
      }
      // An interrupt must never wait behind the operation it is intended to stop.
      try {
        return Promise.resolve(this.adapter.perform(clone(command))).catch((error) =>
          failure("recoverable-error", errorText(error)),
        );
      } catch (error) {
        return Promise.resolve(failure("recoverable-error", errorText(error)));
      }
    }
    if (this.activeAction)
      return Promise.resolve(failure("busy", "Une opération est en cours. Attendre sa fin ou l’annuler."));
    if (this.transaction?.closing) return Promise.resolve(failure("busy", "La transaction précédente se termine."));
    let input: AppCommand;
    try {
      input = clone(command);
    } catch {
      return Promise.resolve(failure("invalid-value", "Commande non sérialisable."));
    }
    const reservedAction =
      !!input &&
      actionCommands.has(input.type) &&
      this.getCapabilities().commands.includes(input.type) &&
      !this.transaction;
    if (reservedAction) {
      this.activeAction = input.type;
      this.cancelBeforeStart = false;
    }
    return this.enqueue(async () => {
      try {
        if (reservedAction && this.cancelBeforeStart) return ok({ cancelled: true });
        return await this.execute(input);
      } catch (error) {
        return failure("recoverable-error", errorText(error));
      } finally {
        if (reservedAction) {
          this.cancelBeforeStart = false;
          this.actionStarted = false;
          if (this.activeAction === input.type) {
            this.activeAction = null;
            this.publish();
          }
        }
      }
    });
  }

  beginTransaction(label: string): TransactionId {
    if (this.isBusy()) throw new Error(TRANSACTION_BUSY_MESSAGE);
    if (typeof label !== "string" || !label.trim() || label.length > 120)
      throw new Error("Libellé de transaction invalide.");
    if (!this.getCapabilities().physicalCheckpoints) throw new Error("Ce moteur ne permet pas de restaurer un geste.");
    const id = `transaction-${++this.transactionSequence}`;
    this.transaction = { id, label: label.trim(), before: this.capture(), closing: false };
    this.publish();
    return id;
  }

  commitTransaction(id: TransactionId): Promise<void> {
    const transaction = this.requireTransaction(id);
    transaction.closing = true;
    return this.enqueue(async () => {
      try {
        const after = this.capture();
        if (!this.equalSnapshots(transaction.before, after))
          this.pushHistory({ label: transaction.label, before: transaction.before, after });
        this.transaction = null;
        this.revision += 1;
        this.publish();
      } catch (error) {
        transaction.closing = false;
        this.publish();
        throw error;
      }
    });
  }

  cancelTransaction(id: TransactionId): Promise<void> {
    const transaction = this.requireTransaction(id);
    transaction.closing = true;
    return this.enqueue(async () => {
      try {
        await this.restore(transaction.before);
      } finally {
        this.transaction = null;
        this.publish();
      }
    });
  }

  private requireTransaction(id: string): Transaction {
    if (!this.transaction || this.transaction.id !== id || this.transaction.closing)
      throw new Error("Transaction inconnue ou déjà terminée.");
    return this.transaction;
  }

  private capture(): Snapshot {
    return {
      document: clone(this.document),
      initial: clone(this.initial),
      selection: [...this.selection],
      simulation: clone(this.simulation),
      checkpoint: this.adapter.captureCheckpoint(),
      welcomeIntact: this.welcomeIntact,
    };
  }

  private equalSnapshots(a: Snapshot, b: Snapshot): boolean {
    try {
      // Deliberately ignore the live clock; sleeping until mouseup is not a user edit.
      return JSON.stringify([a.document, a.checkpoint]) === JSON.stringify([b.document, b.checkpoint]);
    } catch {
      return false;
    }
  }

  private async restore(snapshot: Snapshot): Promise<void> {
    const restored = clone(snapshot.document);
    // Identity allocation is monotonic metadata, not a restorable artistic choice.
    restored.nextObjectId = Math.max(restored.nextObjectId, this.objectSequence);
    await this.adapter.restoreCheckpoint(snapshot.checkpoint, freeze(clone(restored)));
    this.document = restored;
    this.initial = clone(snapshot.initial);
    this.welcomeIntact = snapshot.welcomeIntact;
    this.selection = [...snapshot.selection];
    this.simulation = clone(snapshot.simulation);
    this.objectSequence = Math.max(this.objectSequence, this.document.nextObjectId);
    this.revision += 1;
  }

  private pushHistory(entry: HistoryEntry): void {
    if (!this.getCapabilities().history) return;
    this.undoStack.push(entry);
    if (this.undoStack.length > this.historyLimit) this.undoStack.shift();
    this.redoStack.length = 0;
  }

  private checkDocument(document: SceneDocument): Extract<CommandResult, { ok: false }> | null {
    if (document.engine === "volumetric" && document.objects.some((object) => object.mascot || object.prop))
      return failure(
        "unavailable",
        "Les mascottes et obstacles utilisent le moteur hybride. Retire-les avant de passer au laboratoire.",
      ) as Extract<CommandResult, { ok: false }>;
    if (
      document.waveMachine &&
      document.waveMachine.mode !== "off" &&
      (document.engine !== "hybrid" || !hasBasin(document.floor))
    )
      return failure("unavailable", "La machine à vagues nécessite le bassin et le moteur hybride.") as Extract<
        CommandResult,
        { ok: false }
      >;
    if (document.engine === "volumetric" && hasBasin(document.floor))
      return failure(
        "unavailable",
        "Le bassin utilise le moteur hybride. Choisis un autre décor avant de passer au laboratoire.",
      ) as Extract<CommandResult, { ok: false }>;
    const capabilities = this.adapter.getCapabilities(document.engine);
    if (!capabilities.availableEngines.includes(document.engine))
      return { ok: false, code: "unavailable", message: "Ce moteur n’est pas disponible dans cette version." };
    const limit = Math.min(
      MAX_SCENE_OBJECTS,
      capabilities.maxObjects,
      document.engine === "volumetric" ? 3 : MAX_SCENE_OBJECTS,
    );
    if (document.objects.length > limit)
      return {
        ok: false,
        code: "limit-reached",
        message: `Ce moteur accepte au maximum ${limit} objets.`,
        details: { limit },
      };
    return null;
  }

  private async execute(command: AppCommand): Promise<CommandResult> {
    if (!command || typeof command.type !== "string") return failure("invalid-value", "Commande invalide.");
    const capabilities = this.getCapabilities();
    if (!localCommands.has(command.type) && !capabilities.commands.includes(command.type))
      return failure("unavailable", "Cette commande n’est pas disponible dans le moteur actif.", {
        command: command.type,
      });
    if (
      this.transaction &&
      ["undo", "redo", "loadScene", "reset", "setEngine", "exportScene", ...actionCommands].includes(command.type)
    )
      return failure("busy", "Terminer ou annuler le geste avant cette opération.");

    if (command.type === "select") {
      if (
        !Array.isArray(command.ids) ||
        command.ids.some((id) => !this.document.objects.some((object) => object.id === id))
      )
        return failure("invalid-value", "La sélection contient un objet inconnu.");
      this.selection = [...new Set(command.ids)];
      this.publish();
      return ok();
    }
    if (command.type === "openPanel") {
      if (command.panel !== null && (typeof command.panel !== "string" || command.panel.length > 80))
        return failure("invalid-value", "Panneau invalide.");
      this.panel = command.panel;
      this.publish();
      return ok();
    }
    if (command.type === "dismissMessage") {
      this.simulation.error = null;
      this.publish();
      return ok();
    }
    if (command.type === "exportScene") return ok(encodeScene(this.document));
    if (command.type === "undo" || command.type === "redo") return this.navigateHistory(command.type);
    if (command.type === "frameAll") {
      const before = this.capture();
      try {
        const result = await this.adapter.perform(command);
        if (!result.ok) {
          await this.restore(before);
          return result;
        }
        const camera =
          result.data && typeof result.data === "object" ? (result.data as { camera?: unknown }).camera : undefined;
        if (camera !== undefined) {
          const next = validateScene({ ...this.document, camera });
          this.document = next;
          if (!this.transaction) this.pushHistory({ label: "Tout cadrer", before, after: this.capture() });
          this.revision += 1;
          this.publish();
        }
        return result;
      } catch (error) {
        await this.restore(before);
        return failure("recoverable-error", errorText(error));
      }
    }
    if (command.type === "setPaused") {
      if (typeof command.paused !== "boolean") return failure("invalid-value", "État de pause invalide.");
      const result = await this.adapter.perform(command);
      if (result.ok) {
        this.simulation.paused = command.paused;
        this.simulation.status = this.activeAction === "playRecording" ? "busy" : command.paused ? "paused" : "running";
        this.publish();
      }
      return result;
    }
    if (actionCommands.has(command.type)) {
      if (
        command.type === "exportImage" &&
        (![1080, 2160].includes(command.size) ||
          !Number.isFinite(command.ratio) ||
          command.ratio < 0.25 ||
          command.ratio > 4)
      )
        return failure("invalid-value", "Format d’export invalide.");
      if (
        command.type === "exportAnimation" &&
        (![1080, 2160].includes(command.size) || ![30, 60].includes(command.fps))
      )
        return failure("invalid-value", "Format d’animation invalide.");
      if (
        command.type === "compare" &&
        (typeof command.scenario !== "string" || !command.scenario.length || command.scenario.length > 128)
      )
        return failure("invalid-value", "Scénario invalide.");
      const previousStatus = this.simulation.status;
      const previousPaused = this.simulation.paused;
      this.activeAction = command.type;
      this.actionStarted = true;
      this.simulation.status = "busy";
      this.publish();
      try {
        return await this.adapter.perform(command as RuntimeAction);
      } finally {
        this.activeAction = null;
        this.actionStarted = false;
        if (command.type === "playRecording") this.simulation.paused = previousPaused;
        if (this.simulation.status === "busy") this.simulation.status = previousStatus;
        this.publish();
      }
    }

    let next = clone(this.document);
    next.nextObjectId = Math.max(next.nextObjectId, this.objectSequence);
    let nextSelection = [...this.selection];
    let pauseAfter = false;
    let resultData: unknown;
    const targets = () => next.objects.filter((object) => nextSelection.includes(object.id));

    switch (command.type) {
      case "addText":
      case "applyText": {
        let parsed: ReturnType<typeof parseText>;
        try {
          parsed = parseText(command.text);
        } catch (error) {
          return failure("invalid-value", errorText(error));
        }
        if (parsed.unsupported.length)
          return failure("invalid-value", `Caractères non pris en charge : ${parsed.unsupported.join(" ")}`, {
            unsupported: parsed.unsupported,
            normalizedText: parsed.text,
          });
        if (command.type === "applyText") {
          next.objects = next.objects.filter((object) => object.char === "blob");
          next.text = "";
          next.cursorX = 0.05;
          pauseAfter = true;
        }
        const ids = appendText(next, parsed.text);
        if (command.type === "applyText") nextSelection = ids;
        resultData = { ids, normalizedText: parsed.text };
        break;
      }
      case "addBlob": {
        if (
          command.decorItem !== undefined &&
          (!isDecorItem(command.decorItem) ||
            command.mascot ||
            !command.position ||
            command.position.length !== 3 ||
            command.position.some((n) => !Number.isFinite(n) || Math.abs(n) > 10))
        )
          return failure("invalid-value", "Pose décorative invalide.");
        if (command.mascot !== undefined && typeof command.mascot !== "boolean")
          return failure("invalid-value", "Type de mascotte invalide.");
        if (
          command.prop !== undefined &&
          command.prop !== "block" &&
          command.prop !== "ramp" &&
          command.prop !== "post"
        )
          return failure("invalid-value", "Obstacle invalide.");
        if (command.mascot && command.prop) return failure("invalid-value", "Une mascotte n’est pas un obstacle.");
        if (command.mascotShape !== undefined && (!command.mascot || !isMascotShape(command.mascotShape)))
          return failure("invalid-value", "Forme de mascotte invalide.");
        const id = allocateObjectId(next);
        next.objects.push({
          id,
          char: "blob",
          ...(command.mascot ? { mascot: true as const } : {}),
          ...(command.mascotShape ? { mascotShape: command.mascotShape } : {}),
          ...(command.prop ? { prop: command.prop } : {}),
          flavor: next.defaults.flavor,
          recipeId: next.defaults.recipeId,
          position: [
            next.cursorX,
            command.prop === "post" ? 0.06 : command.prop === "ramp" ? 0.03 : command.prop ? 0.04 : 0.18,
            0,
          ],
          geometry: clone(next.defaults.geometry),
          parameters: clone(next.defaults.parameters),
        });
        if (command.decorItem)
          next.objects[next.objects.length - 1] = decorObject(next, id, command.decorItem, command.position!);
        next.cursorX += command.prop ? 0.12 : 0.09;
        resultData = { ids: [id] };
        break;
      }
      case "setMascotShape": {
        if (!isMascotShape(command.shape)) return failure("invalid-value", "Forme de mascotte invalide.");
        const selected = targets().filter((object) => object.mascot);
        if (!selected.length) return failure("invalid-value", "Sélectionne une mascotte pour changer sa forme.");
        for (const object of selected) object.mascotShape = command.shape;
        break;
      }
      case "deleteSelection": {
        const ids = nextSelection.length
          ? nextSelection
          : next.objects
              .filter((object) => object.char !== "blob")
              .slice(-1)
              .map((object) => object.id);
        if (!ids.length) return ok();
        const letters = next.objects.filter((object) => object.char !== "blob");
        let letterIndex = 0;
        next.text = [...next.text].filter((char) => char === " " || !ids.includes(letters[letterIndex++]!.id)).join("");
        next.objects = next.objects.filter((object) => !ids.includes(object.id));
        nextSelection = [];
        break;
      }
      case "swallowLetter": {
        const mascot = next.objects.find((object) => object.id === command.mascotId && object.mascot);
        const letter = next.objects.find(
          (object) => object.id === command.letterId && object.char !== "blob" && !object.prop,
        );
        if (!mascot || !letter) return failure("invalid-value", "Lettre ou mascotte introuvable.");
        const letters = next.objects.filter((object) => object.char !== "blob");
        let letterIndex = 0;
        next.text = [...next.text].filter((char) => char === " " || letters[letterIndex++]!.id !== letter.id).join("");
        next.objects = next.objects.filter((object) => object.id !== letter.id);
        mascot.eaten = [...(mascot.eaten ?? []), { char: letter.char, flavor: letter.flavor }].slice(-MAX_EATEN);
        nextSelection = nextSelection.filter((id) => id !== letter.id);
        break;
      }
      case "duplicateSelection": {
        if (!nextSelection.length) return failure("invalid-value", "Sélectionner un objet à dupliquer.");
        const copies = targets().map((object) => {
          const copy = clone(object);
          copy.id = allocateObjectId(next);
          delete copy.companionId;
          delete copy.graftedTo;
          copy.position[0] += 0.025;
          copy.position[2] += 0.025;
          return copy;
        });
        next.objects.push(...copies);
        nextSelection = copies.map((copy) => copy.id);
        next.text += copies
          .filter((object) => object.char !== "blob")
          .map((object) => object.char)
          .join("");
        break;
      }
      case "setColor":
        if (!isFlavor(command.flavor)) return failure("invalid-value", "Couleur inconnue.");
        if (nextSelection.length) for (const object of targets()) object.flavor = command.flavor;
        else next.defaults.flavor = command.flavor;
        break;
      case "applyRecipe": {
        const recipe = getRecipe(command.recipeId);
        if (!recipe) return failure("invalid-value", "Recette inconnue.");
        if (!recipe.engines.includes(next.engine))
          return failure("unavailable", "Cette recette n’est pas compatible avec le moteur actif.");
        if (next.engine === "volumetric" && !command.restart)
          return failure("restart-required", "Changer de matière dans le laboratoire redémarre la simulation.");
        if (nextSelection.length)
          for (const object of targets()) {
            object.parameters = clone(recipe.parameters);
            object.recipeId = recipe.id;
          }
        else {
          next.defaults.parameters = clone(recipe.parameters);
          next.defaults.recipeId = recipe.id;
        }
        break;
      }
      case "setParameter": {
        const definition = getParameter(command.id);
        if (
          !definition ||
          !Number.isFinite(command.value) ||
          command.value < definition.min ||
          command.value > definition.max
        )
          return failure("invalid-value", "Valeur hors des limites du paramètre.");
        if (!definition.engines.includes(next.engine) || !capabilities.parameterIds.includes(command.id))
          return failure("unavailable", "Ce paramètre n’est pas pris en charge par le moteur actif.");
        if (definition.application === "restart" && nextSelection.length && !command.restart)
          return failure(
            "restart-required",
            "Cette modification reconstruit la forme initiale des objets sélectionnés.",
          );
        const selected = nextSelection.length ? targets() : [next.defaults];
        for (const object of selected) {
          if (command.id in object.parameters) {
            object.parameters[command.id as keyof MaterialParameters] = command.value;
            object.recipeId = "custom";
          } else object.geometry[command.id as keyof typeof object.geometry] = command.value;
        }
        pauseAfter = definition.application === "restart" && nextSelection.length > 0;
        break;
      }
      case "setFusionMode":
        next.fusionMode = command.mode;
        break;
      case "setQuality":
        next.quality = command.quality;
        break;
      case "setEngine":
        if (command.engine === next.engine) return ok();
        if (!capabilities.availableEngines.includes(command.engine))
          return failure("unavailable", "Ce moteur n’est pas disponible.");
        if (!command.restart)
          return failure("restart-required", "Le changement de moteur repart de la scène initiale.");
        next.engine = command.engine;
        nextSelection = [];
        break;
      case "setLabProfile":
        if (command.profile === next.labProfile) return ok();
        if (next.engine === "volumetric" && !command.restart)
          return failure("restart-required", "Le changement de profil repart de la scène initiale.");
        next.labProfile = command.profile;
        break;
      case "setLight": {
        if (!command.value || typeof command.value !== "object" || Array.isArray(command.value))
          return failure("invalid-value", "Lumière invalide.");
        const preset = command.value.preset,
          hour = next.light.hour;
        if (preset && preset !== "custom" && Object.hasOwn(LIGHT_PRESETS, preset))
          next.light = { ...clone(LIGHT_PRESETS[preset]), ...(hour !== undefined ? { hour } : {}) };
        next.light = { ...next.light, ...command.value };
        // The time of day is not a light setting of its own: it keeps the chosen preset.
        if (!preset && Object.keys(command.value).some((key) => key !== "hour")) next.light.preset = "custom";
        if (
          next.light.hour !== undefined &&
          !(Number.isFinite(next.light.hour) && next.light.hour >= 0 && next.light.hour <= 24)
        )
          return failure("invalid-value", "Heure invalide.");
        break;
      }
      case "setFloor":
        if (next.floor === command.floor) break;
        if (this.welcomeIntact) {
          const welcome = createWelcomeDocument(command.floor);
          next.objects.forEach((object, i) => {
            object.position = clone(welcome.objects[i]!.position);
          });
          next.camera = clone(welcome.camera);
        } else next = seatObjectsForFloor(next, command.floor);
        next.floor = command.floor;
        if (!hasBasin(command.floor)) delete next.waveMachine;
        break;
      case "setWaveMachine":
        if (next.engine !== "hybrid" || !hasBasin(next.floor))
          return failure("unavailable", "La machine à vagues nécessite le bassin et le moteur hybride.");
        next.waveMachine = { mode: command.mode };
        break;
      case "setCamera":
        next.camera = { position: command.position, target: command.target };
        break;
      case "moveObjects":
        if (
          !Array.isArray(command.positions) ||
          new Set(command.positions.map((move) => move.id)).size !== command.positions.length
        )
          return failure("invalid-value", "Déplacement invalide.");
        for (const move of command.positions) {
          const object = next.objects.find((item) => item.id === move.id);
          if (!object) return failure("invalid-value", "Objet inconnu.");
          object.position = move.position;
        }
        break;
      case "syncGrafts": {
        if (
          !Array.isArray(command.grafts) ||
          new Set(command.grafts.map((item) => item.id)).size !== command.grafts.length
        )
          return failure("invalid-value", "Chimère invalide.");
        for (const move of command.positions ?? []) {
          const object = next.objects.find((item) => item.id === move.id);
          if (!object) return failure("invalid-value", "Objet inconnu.");
          object.position = move.position;
        }
        for (const object of next.objects) delete object.graftedTo;
        for (const item of command.grafts) {
          const object = next.objects.find((candidate) => candidate.id === item.id);
          if (!object) return failure("invalid-value", "Objet inconnu.");
          object.graftedTo = { host: item.host, seat: [...item.seat] as unknown as typeof item.seat };
        }
        break;
      }
      case "alignSelection": {
        if (!["x", "y", "z"].includes(command.axis) || nextSelection.length < 2)
          return failure("invalid-value", "Sélectionner au moins deux objets à aligner.");
        const axis = ["x", "y", "z"].indexOf(command.axis);
        const selected = targets();
        const center = selected.reduce((sum, object) => sum + object.position[axis]!, 0) / selected.length;
        for (const object of selected) object.position[axis] = center;
        pauseAfter = true;
        break;
      }
      case "recenter": {
        const selected = nextSelection.length ? targets() : next.objects;
        if (!selected.length) return ok();
        const x = selected.reduce((sum, object) => sum + object.position[0], 0) / selected.length;
        const z = selected.reduce((sum, object) => sum + object.position[2], 0) / selected.length;
        for (const object of selected) {
          object.position[0] -= x;
          object.position[2] -= z;
        }
        pauseAfter = true;
        break;
      }
      case "reset":
        next = clone(this.initial);
        nextSelection = [];
        break;
      case "loadScene":
        try {
          next = typeof command.scene === "string" ? decodeScene(command.scene) : validateScene(command.scene);
        } catch (error) {
          return failure("invalid-value", errorText(error));
        }
        nextSelection = [];
        pauseAfter = true;
        break;
      case "renameScene":
        next.name = command.name;
        break;
      default:
        return failure("unavailable", "Commande inconnue.");
    }

    // A part follows its mascot: deleting, swallowing or replacing the host frees it.
    for (const object of next.objects)
      if (object.graftedTo && !next.objects.some((host) => host.id === object.graftedTo!.host && host.mascot))
        delete object.graftedTo;
    next.nextObjectId = Math.max(next.nextObjectId, this.objectSequence);
    try {
      next = validateScene(next);
    } catch (error) {
      return failure("invalid-value", errorText(error));
    }
    const capabilityError = this.checkDocument(next);
    if (capabilityError) return capabilityError;
    const explicitRestart =
      command.type === "reset" ||
      command.type === "loadScene" ||
      (command.type === "applyRecipe" && next.engine === "volumetric" && command.restart);
    if (!explicitRestart && JSON.stringify(next) === JSON.stringify(this.document)) return ok(resultData);
    return this.apply(command, next, nextSelection, pauseAfter, resultData);
  }

  private async apply(
    command: AppCommand,
    next: SceneDocument,
    selection: ObjectId[],
    pauseAfter: boolean,
    data: unknown,
  ): Promise<CommandResult> {
    const before = this.capture();
    try {
      const applied =
        command.type === "renameScene"
          ? undefined
          : await this.adapter.applyDocument(command, freeze(clone(next)), freeze(clone(this.document)));
      if (applied && !applied.ok) {
        await this.adapter.restoreCheckpoint(before.checkpoint, freeze(clone(before.document)));
        return applied;
      }
      if (
        (autoFrameCommands.has(command.type) && !(command.type === "addBlob" && command.decorItem)) ||
        (command.type === "setFloor" &&
          !this.welcomeIntact &&
          (hasSalon(next.floor) || hasBasin(next.floor) || hasCandy(next.floor) || hasTown(next.floor)))
      ) {
        const framed = await this.adapter.perform({ type: "frameAll" });
        const camera =
          framed.ok && framed.data && typeof framed.data === "object"
            ? (framed.data as { camera?: SceneDocument["camera"] }).camera
            : undefined;
        if (camera) next.camera = camera;
      }
      if (pauseAfter) {
        const paused = await this.adapter.perform({ type: "setPaused", paused: true });
        if (!paused.ok) {
          await this.adapter.restoreCheckpoint(before.checkpoint, freeze(clone(before.document)));
          return paused;
        }
      }
      this.document = next;
      if (command.type === "loadScene" || command.type === "reset") this.welcomeIntact = isWelcomeDocument(next);
      else if (command.type !== "setFloor") this.welcomeIntact = false;
      this.selection = selection;
      if (pauseAfter) this.simulation = { ...this.simulation, paused: true, status: "paused" };
      if (["reset", "setEngine", "setLabProfile", "loadScene"].includes(command.type)) this.simulation.time = 0;
      if (command.type === "loadScene") this.initial = clone(next);
      this.objectSequence = Math.max(this.objectSequence, next.nextObjectId);
      if (command.type === "setEngine" || (command.type === "loadScene" && command.freshHistory)) {
        this.undoStack.length = 0;
        this.redoStack.length = 0;
      } else if (!this.transaction)
        this.pushHistory({
          label:
            command.type === "addBlob" && command.decorItem
              ? "Installer un objet"
              : command.type === "addBlob" && command.mascot
                ? "Ajouter une mascotte"
                : command.type === "addBlob" && command.prop === "post"
                  ? "Ajouter un poteau"
                  : command.type === "addBlob" && command.prop === "block"
                    ? "Ajouter un bloc"
                    : command.type === "addBlob" && command.prop === "ramp"
                      ? "Ajouter une rampe"
                      : (labels[command.type] ?? "Modifier la scène"),
          before,
          after: this.capture(),
        });
      this.revision += 1;
      this.publish();
      return ok(data);
    } catch (error) {
      try {
        await this.restore(before);
      } catch (restoreError) {
        this.simulation = {
          ...this.simulation,
          paused: true,
          status: "error",
          error: `Restauration impossible : ${errorText(restoreError)}`,
        };
        this.publish();
      }
      return failure("recoverable-error", errorText(error));
    }
  }

  private async navigateHistory(direction: "undo" | "redo"): Promise<CommandResult> {
    if (!this.getCapabilities().history)
      return failure("unavailable", "L’historique n’est pas disponible dans ce moteur.");
    const source = direction === "undo" ? this.undoStack : this.redoStack;
    const destination = direction === "undo" ? this.redoStack : this.undoStack;
    const entry = source.at(-1);
    if (!entry) return ok();
    const before = this.capture();
    try {
      await this.restore(direction === "undo" ? entry.before : entry.after);
    } catch (error) {
      await this.restore(before);
      return failure("recoverable-error", errorText(error));
    }
    source.pop();
    destination.push(entry);
    this.publish();
    return ok();
  }
}

export function createJellyApp(
  adapter: JellyRuntimeAdapter,
  document = createDefaultDocument(),
  historyLimit = 60,
): JellyAppController {
  return new JellyAppController(adapter, document, historyLimit);
}
