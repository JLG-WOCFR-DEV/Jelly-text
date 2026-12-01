import { syncChimera } from "./chimera-sync.ts";
import { villageAuthoringPositions } from "./village-driver.ts";
import type { EngineHost } from "../engines/host.ts";
import type { PlayInput } from "../input.ts";
import type { JellyApp, SceneDocument, TransactionId } from "../app/index.ts";
import type { InteractionMode } from "../app/types.ts";
import type { RuntimeUi } from "../ui/runtime-ui.ts";
import type { RecordedIntent } from "../services/recording.ts";
import type { PerspectiveCamera } from "three/webgpu";
import { admitObjectTransaction, facadeErrorText } from "../gestures.ts";
import { ExploreInput, walkVector, stickWalk } from "../explore.ts";
import { releaseMascotControl } from "../physics/mascot-control.ts";
import {
  EXPLORE_NEED_MASCOT,
  exploreMascotId,
  exploreRecoverRadius,
  followLookHeight,
  recoverExplorePose,
  walkRecordingDelta,
} from "../explore-session.ts";

export type ExplorerSessionPorts = {
  host: Pick<EngineHost, "hybrid" | "objectId">;
  input: Pick<PlayInput, "controls" | "mode" | "setMode" | "follow">;
  camera: Pick<PerspectiveCamera, "position">;
  canvas: Pick<HTMLElement, "tabIndex" | "focus">;
  app: () => JellyApp;
  ui: () => Pick<RuntimeUi, "setProgress" | "setToolMode"> | null;
  document: () => Readonly<SceneDocument>;
  reduced: () => boolean;
  recording: () => boolean;
  record: (intent: RecordedIntent) => void;
  entered: () => void;
};

/** Owns the live Explorer transaction, controls and recording deltas. */
export function createExplorerSession(ports: ExplorerSessionPorts) {
  const { host, input, camera, canvas, record } = ports;
  const ui = {
    setProgress: (text: string) => ports.ui()?.setProgress(text),
    setToolMode: (mode: InteractionMode) => ports.ui()?.setToolMode(mode),
  };
  let exploreTx: TransactionId | null = null;
  let exploreObjectId: string | null = null;
  let exploreStart: { px: number; py: number; pz: number } | null = null;
  let recordedWalkSig = "";
  let recordedWalkId: string | null = null;
  const exploreKeys = new ExploreInput();
  const mascotBody = () => {
    const mascot = exploreObjectId ?? exploreMascotId(ports.document().objects);
    return mascot ? (host.hybrid?.world.bodies.find((item) => host.objectId(item.id) === mascot) ?? null) : null;
  };
  const flushRecordedWalk = (): void => {
    if (!ports.recording() || !recordedWalkId || recordedWalkSig === "") return;
    record({ type: "walk", objectId: recordedWalkId, x: 0, z: 0, active: false });
    recordedWalkSig = "";
  };
  const applyExploreIntent = (): void => {
    const body = mascotBody();
    if (!body || !exploreKeys.enabled) return;
    const buttons = exploreKeys.buttons();
    const fx = input.controls.target.x - camera.position.x,
      fz = input.controls.target.z - camera.position.z;
    const vector = buttons.stick ? stickWalk(buttons.stick, fx, fz) : walkVector(buttons, fx, fz);
    const walk = {
      ...vector,
      running: buttons.run || (!!buttons.stick && Math.hypot(buttons.stick.x, buttons.stick.y) > 0.85),
    };
    const jump = exploreKeys.consumeJump();
    if (body.asleep && !walk.x && !walk.z && !jump) return;
    body.control = { ...walk, jump: jump || !!body.control?.jump };
    if (ports.recording()) {
      const objectId = host.objectId(body.id);
      if (objectId) {
        if (jump) record({ type: "jump", objectId });
        recordedWalkId = objectId;
        const next = walkRecordingDelta(recordedWalkSig, walk);
        if (next.emit) record({ type: "walk", objectId, ...next.emit });
        recordedWalkSig = next.sig;
      }
    }
  };
  const recoverAndFollow = (): void => {
    const body = mascotBody();
    if (!body) return;
    if (recoverExplorePose(body, exploreStart, exploreRecoverRadius(ports.document().floor)))
      releaseMascotControl(body);
    input.follow(body.px, followLookHeight(body.py), body.pz);
  };
  const leaveExplore = (): void => {
    const controlledObject = exploreObjectId;
    flushRecordedWalk();
    const body = mascotBody();
    if (body) releaseMascotControl(body);
    exploreKeys.enabled = false;
    exploreKeys.clear();
    exploreObjectId = null;
    input.controls.enableDamping = !ports.reduced();
    if (exploreTx) {
      const transaction = exploreTx;
      exploreTx = null;
      void (async () => {
        if (host.hybrid) {
          const hybrid = host.hybrid;
          await syncChimera(
            {
              hybrid: {
                positions: () => villageAuthoringPositions(ports.document(), hybrid.positions(), controlledObject),
                grafts: () => hybrid.grafts(),
              },
            },
            ports.app(),
          );
        }
        await ports.app().dispatch({
          type: "setCamera",
          position: camera.position.toArray() as [number, number, number],
          target: input.controls.target.toArray() as [number, number, number],
        });
        await ports.app().commitTransaction(transaction);
      })().catch((error) => ui?.setProgress(facadeErrorText(error)));
    }
    ui?.setProgress("");
  };
  const changeMode = (mode: InteractionMode): void => {
    if (mode === "explore") {
      const mascot = exploreMascotId(
        ports.app().getState().document.objects,
        ports.app().getState().presentation.selection,
      );
      if (!mascot) {
        ui?.setProgress(EXPLORE_NEED_MASCOT);
        ui?.setToolMode("move");
        input.setMode("move");
        return;
      }
      exploreObjectId = mascot;
      exploreKeys.enabled = true;
      exploreKeys.clear();
      input.setMode("explore");
      input.controls.enableDamping = false;
      canvas.tabIndex = -1;
      canvas.focus({ preventScroll: true });
      void admitObjectTransaction({
        whenIdle: () => ports.app().whenIdle(),
        stillHeld: () => input.mode === "explore" && !exploreTx && !!host.hybrid,
        begin: () => {
          exploreTx = ports.app().beginTransaction("Incarner une mascotte");
          return exploreTx;
        },
      })
        .then((admitted) => {
          if (!admitted || input.mode !== "explore") return;
          ports.entered();
          const body = mascotBody();
          exploreStart = body ? { px: body.px, py: body.py, pz: body.pz } : null;
          // The pad beside the scene carries the controls; a second banner would only repeat them.
          ui?.setProgress("");
        })
        .catch((error) => {
          ui?.setProgress(facadeErrorText(error));
          exploreKeys.enabled = false;
          ui?.setToolMode("move");
          input.setMode("move");
        });
      return;
    }
    leaveExplore();
    input.setMode(mode);
  };
  const returnToStart = (): void => {
    if (!exploreTx || !host.hybrid) return;
    const id = exploreTx;
    exploreTx = null;
    void ports
      .app()
      .cancelTransaction(id)
      .then(async () => {
        if (input.mode !== "explore") return;
        const admitted = await admitObjectTransaction({
          whenIdle: () => ports.app().whenIdle(),
          stillHeld: () => input.mode === "explore" && !exploreTx && !!host.hybrid,
          begin: () => {
            exploreTx = ports.app().beginTransaction("Explorer");
            return exploreTx;
          },
        });
        if (!admitted) return;
        const body = mascotBody();
        exploreStart = body ? { px: body.px, py: body.py, pz: body.pz } : null;
      })
      .catch((error) => ui?.setProgress(facadeErrorText(error)));
  };
  return {
    keys: exploreKeys,
    mascotBody,
    applyIntent: applyExploreIntent,
    recoverAndFollow,
    leave: leaveExplore,
    changeMode,
    returnToStart,
    flushRecordedWalk,
    objectId: () => exploreObjectId,
    resetRecording: () => {
      recordedWalkSig = "";
      recordedWalkId = null;
    },
  };
}
