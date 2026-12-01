import type { EngineHost } from "../engines/host.ts";
import type { PlayInput } from "../input.ts";
import type { AppCommand, JellyApp, SceneDocument, TransactionId } from "../app/index.ts";
import type { RuntimeUi } from "../ui/runtime-ui.ts";
import type { PropMeshes } from "../graphics/props.ts";
import type { RecordedIntent } from "../services/recording.ts";
import type { createCompanionSession } from "./companion-session.ts";
import type { createExplorerSession } from "./explorer-session.ts";
import { admitObjectTransaction, facadeErrorText } from "../gestures.ts";
import { bounceTargetIds, movedPosition, restingHeight } from "../object-gestures.ts";
import { sceneSolids } from "../physics/scene-solids.ts";
import { bodyHalfHeight } from "../sdf/field.ts";

export type EditorGesturePorts = {
  host: Pick<EngineHost, "hybrid" | "objectId" | "physicalId" | "samples" | "beginGrab" | "endGrab">;
  input: PlayInput;
  props: Pick<PropMeshes, "solids">;
  app: () => JellyApp;
  ui: () => RuntimeUi | null;
  document: () => Readonly<SceneDocument>;
  companion: Pick<ReturnType<typeof createCompanionSession>, "cue" | "poke">;
  explorer: Pick<ReturnType<typeof createExplorerSession>, "leave">;
  /** The game keeps the player embodied: no colour menu on a right click. */
  game: boolean;
  /** A measure, a capture or a replay owns the scene. */
  manual: () => boolean;
  playing: () => boolean;
  operating: () => boolean;
  recording: () => boolean;
  furnishing: () => boolean;
  paused: () => boolean;
  setPaused: (paused: boolean) => void;
  unpause: () => void;
  record: (intent: RecordedIntent) => void;
  syncChimera: () => void;
  dispatch: (command: AppCommand) => void;
};

/** Selecting, grabbing, throwing, placing and bouncing shapes, each gesture one transaction of the document. */
export function installEditorGestures(ports: EditorGesturePorts) {
  const { host, input, props, companion, explorer, game, manual, playing, operating, recording, record, dispatch } =
    ports;
  const { document: doc, app, ui } = ports;
  let gesture: TransactionId | null = null,
    grabObject: string | null = null;
  let moveOrigin: [number, number, number] | null = null;
  let pauseBeforeMove = false;
  let moveLatest: AppCommand | null = null;
  let moveFlush: Promise<void> = Promise.resolve();
  const queueMove = (command: AppCommand) => {
    moveLatest = command;
    moveFlush = moveFlush.then(async () => {
      if (!moveLatest) return;
      const next = moveLatest;
      moveLatest = null;
      const result = await app().dispatch(next);
      if (!result.ok) ui()?.setProgress(result.message);
    });
  };
  const settleMoves = () => moveFlush;
  const bounceSelection = async (): Promise<void> => {
    if (input.mode === "explore" || manual() || playing() || input.ownsPointer() || gesture) return;
    if (!host.hybrid) {
      ui()?.setProgress("Le rebond utilise le moteur hybride.");
      return;
    }
    const selection = app().getState().presentation.selection;
    const ids = bounceTargetIds(selection, doc().objects, (id) => host.physicalId(id));
    if (!ids.length) return;
    try {
      let transaction: TransactionId | null = null;
      const admitted = await admitObjectTransaction({
        whenIdle: () => app().whenIdle(),
        stillHeld: () => input.mode !== "explore" && !manual() && !playing() && !input.ownsPointer() && !gesture,
        begin: () => {
          transaction = app().beginTransaction("Faire rebondir");
          return transaction;
        },
      });
      if (!admitted || !transaction) return;
      host.hybrid.world.bounce(ids);
      if (recording())
        for (const id of ids) {
          const objectId = host.objectId(id);
          if (objectId) record({ type: "bounce", objectId });
        }
      ports.unpause();
      await app().commitTransaction(transaction);
    } catch (error) {
      ui()?.setProgress(facadeErrorText(error));
    }
  };
  // Right click on a shape: select it, then offer its colours at the pointer.
  input.onContextPick = ({ bodyId, solidId }, clientX, clientY) => {
    if (game) return;
    const objectId = solidId ?? (bodyId === null ? null : host.objectId(bodyId));
    if (!objectId || manual() || playing() || operating()) {
      ui()?.closeColorMenu();
      return;
    }
    if (input.mode === "explore") {
      explorer.leave();
      ui()?.setToolMode("move");
      input.setMode("move");
    }
    void app()
      .whenIdle()
      .then(() => app().dispatch({ type: "select", ids: [objectId] }))
      .then((result) => {
        if (result.ok) ui()?.openColorMenu(objectId, clientX, clientY);
      })
      .catch((error) => ui()?.setProgress(facadeErrorText(error)));
  };
  input.onTap = (id) => {
    if (input.mode !== "explore") companion.poke(id);
  };
  input.onSelect = (id, additive, objectId) => {
    if (ports.furnishing()) return;
    const selected = objectId ?? (id === null || id < 0 ? null : host.objectId(id));
    if (selected && input.mode !== "explore")
      companion.cue({ type: "select", mascot: !!doc().objects.find((object) => object.id === selected)?.mascot });
    const current = app().getState().presentation.selection;
    dispatch({
      type: "select",
      ids: selected
        ? additive
          ? current.includes(selected)
            ? current.filter((x) => x !== selected)
            : [...current, selected]
          : [selected]
        : [],
    });
  };
  input.onGrabBegin = (id, x, y, z, precise) => {
    if (ports.furnishing()) return false;
    if (manual() || playing() || input.mode === "explore") return false;
    const generation = input.admissionGeneration();
    const solidId = input.pickedSolidId;
    if (solidId && (input.mode !== "move" || !host.hybrid)) return false;
    // One touch tool: a drag grabs and can throw; obstacles, a paused scene, a long press or Alt place precisely.
    const placing = input.mode === "move" && !!host.hybrid && (!!solidId || precise || ports.paused());
    ui()?.setProgress("");
    return admitObjectTransaction({
      whenIdle: () => app().whenIdle(),
      stillHeld: () => input.ownsAdmission(generation, id),
      begin: () => {
        gesture = app().beginTransaction(placing ? "Déplacer un objet" : "Attraper la gelée");
        return gesture;
      },
    })
      .then((admitted) => {
        if (!admitted) return false;
        if (!input.ownsAdmission(generation, id)) {
          const transaction = gesture;
          gesture = null;
          if (transaction)
            void app()
              .cancelTransaction(transaction)
              .catch((error) => ui()?.setProgress(facadeErrorText(error)));
          return false;
        }
        ui()?.setProgress("");
        void app().dispatch({ type: "dismissMessage" });
        if (solidId) {
          const solid = props.solids(doc()).find((item) => item.id === solidId);
          if (!solid) {
            const transaction = gesture;
            gesture = null;
            if (transaction) void app().cancelTransaction(transaction);
            return false;
          }
          grabObject = solidId;
          moveOrigin = [solid.px, solid.py, solid.pz];
          pauseBeforeMove = ports.paused();
          ports.setPaused(true);
          return true;
        }
        grabObject = host.objectId(id);
        if (placing) {
          const body = host.samples().find((b) => b.id === id);
          if (!body) {
            const transaction = gesture;
            gesture = null;
            grabObject = null;
            if (transaction) void app().cancelTransaction(transaction);
            return false;
          }
          moveOrigin = [body.px, body.py, body.pz];
          pauseBeforeMove = ports.paused();
          ports.setPaused(true);
          return true;
        }
        host.beginGrab(id, x, y, z);
        ports.unpause();
        const b = host.samples().find((b) => b.id === id);
        if (grabObject && b)
          record({
            type: "grab-start",
            objectId: grabObject,
            localPoint: [x - b.px, y - b.py, z - b.pz],
            target: [x, y, z],
          });
        return true;
      })
      .catch((error) => {
        ui()?.setProgress(facadeErrorText(error));
        return false;
      });
  };
  input.onDragMove = (_id, delta) => {
    if (!moveOrigin || !grabObject) return;
    const solid = props.solids(doc()).find((item) => item.id === grabObject);
    // Dropping onto the sofa, the table or a block rests on it instead of sinking into it.
    const supports = sceneSolids(doc()),
      x = moveOrigin[0] + delta[0],
      z = moveOrigin[2] + delta[2];
    if (solid) {
      queueMove({
        type: "moveObjects",
        positions: [
          {
            id: grabObject,
            position: movedPosition(moveOrigin, delta, restingHeight(x, z, solid.hy, supports, grabObject)),
          },
        ],
      });
      return;
    }
    const body = host.samples().find((b) => host.objectId(b.id) === grabObject);
    if (!body) return;
    queueMove({
      type: "moveObjects",
      positions: [
        {
          id: grabObject,
          position: movedPosition(moveOrigin, delta, restingHeight(x, z, bodyHalfHeight(body), supports, grabObject)),
        },
      ],
    });
  };
  input.onGrabEnd = (cancelled) => {
    if (!cancelled && grabObject) companion.cue({ type: "gesture", kind: moveOrigin ? "place" : "grab" });
    const restorePause = moveOrigin ? pauseBeforeMove : null;
    if (moveOrigin) {
      moveOrigin = null;
      grabObject = null;
      const transaction = gesture;
      gesture = null;
      void settleMoves()
        .then(() => {
          if (transaction)
            return cancelled ? app().cancelTransaction(transaction) : app().commitTransaction(transaction);
        })
        .catch((error) => ui()?.setProgress(facadeErrorText(error)));
      if (restorePause !== null)
        queueMicrotask(() => {
          ports.setPaused(restorePause);
        });
      return;
    }
    host.endGrab(input.grab, cancelled);
    if (grabObject) record({ type: "grab-end", objectId: grabObject });
    grabObject = null;
    const transaction = gesture;
    gesture = null;
    if (!transaction) return;
    if (cancelled)
      void app()
        .cancelTransaction(transaction)
        .catch((error) => ui()?.setProgress(facadeErrorText(error)));
    else {
      if (!recording()) ports.syncChimera();
      void app()
        .commitTransaction(transaction)
        .catch((error) => ui()?.setProgress(facadeErrorText(error)));
    }
  };
  return {
    bounce: bounceSelection,
    /** The open gesture transaction, if a shape is held. */
    gesture: () => gesture,
    /** The object a gesture holds, for recording and the chimera's authored positions. */
    held: () => grabObject,
  };
}
