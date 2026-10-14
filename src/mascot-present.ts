import type { SceneDocument } from "./app/types.ts";
import type { FaceUpdateContext } from "./graphics/mascot.ts";
import type { RenderQuality } from "./services/quality.ts";
import type { BodySample } from "./sdf/field.ts";

/** Face then interior bubbles share one document/body snapshot per frame. */
export type MascotGraphics = {
  faces: {
    update(
      document: Readonly<SceneDocument>,
      bodies: readonly BodySample[],
      physicalId: (id: string) => number | null,
      time: number,
      reduced: boolean,
      context?: FaceUpdateContext,
    ): void;
  };
  bubbles: {
    update(
      document: Readonly<SceneDocument>,
      bodies: readonly BodySample[],
      physicalId: (id: string) => number | null,
      reduced: boolean,
      settings?: Pick<RenderQuality, "pixelBudget" | "causticSize">,
      reviewCount?: number,
      riseOf?: (physicalId: number) => number,
    ): void;
  };
};

export function presentMascotGraphics(
  graphics: MascotGraphics,
  document: Readonly<SceneDocument>,
  bodies: readonly BodySample[],
  physicalId: (id: string) => number | null,
  time: number,
  reduced: boolean,
  context: FaceUpdateContext,
  settings: Pick<RenderQuality, "pixelBudget" | "causticSize">,
  riseOf?: (physicalId: number) => number,
): void {
  graphics.faces.update(document, bodies, physicalId, time, reduced, context);
  graphics.bubbles.update(document, bodies, physicalId, reduced, settings, undefined, riseOf);
}
