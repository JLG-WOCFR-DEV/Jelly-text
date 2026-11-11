// What the runtime asks of the interface around the scene. The Studio's chrome and the game's each provide it
// (plan 020, A5): the runtime never imports either, so the game ships without the editor's panels.
import type { JellyApp } from "../app/index.ts";
import type { InteractionMode } from "../app/types.ts";
import type { FaceSituation } from "../graphics/expression.ts";
import type { ChallengeId } from "../services/challenges.ts";
import type { CoachSignal } from "../services/coach.ts";
import type { ChromeOptions } from "./chrome.ts";

export type RuntimeUi = {
  dispose(): void;
  /** One polite line for assistive technology. */
  announce(text: string): void;
  /** The label of the embodied mascot's action button, or null when there is nothing to act on. */
  setVillageAction(label: string | null): void;
  setDiagnostics(report: string): void;
  /** A short status line: a recording, an operation, an error. Empty clears it. */
  setProgress(text: string): void;
  /** True when a help panel was open and is now closed. */
  closeHelp(): boolean;
  closeDecor(): boolean;
  setToolMode(mode: InteractionMode): void;
  setMascotFaces(faces: readonly { id: string; situation: FaceSituation }[]): void;
  openColorMenu(objectId: string, clientX: number, clientY: number): void;
  closeColorMenu(): void;
  /** True the first time a goal is met. */
  completeChallenge(id: ChallengeId): boolean;
  cue(signal: CoachSignal): void;
};
export type RuntimeUiOptions = ChromeOptions;
export type MountRuntimeUi = (root: HTMLElement, app: JellyApp, options: RuntimeUiOptions) => RuntimeUi;
