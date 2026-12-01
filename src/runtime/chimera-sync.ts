import type { EngineHost } from "../engines/host.ts";
import type { JellyApp } from "../app/index.ts";
import { facadeErrorText } from "../gestures.ts";

type ChimeraHost = { hybrid: Pick<NonNullable<EngineHost["hybrid"]>, "positions" | "grafts"> | null };

/** Enqueue the physical grafts and poses together, before the owning transaction commits. */
export function syncChimera(host: ChimeraHost, app: Pick<JellyApp, "dispatch">) {
  return app.dispatch({
    type: "syncGrafts",
    positions: host.hybrid?.positions() ?? [],
    grafts: host.hybrid?.grafts() ?? [],
  });
}

export type ChimeraSyncPorts = {
  host: ChimeraHost;
  app: () => Pick<JellyApp, "whenIdle" | "getState" | "beginTransaction" | "dispatch" | "commitTransaction">;
  live: () => boolean;
  exploring: () => boolean;
  gesturing: () => boolean;
  progress: (message: string) => void;
};

/** Spontaneous chimeras get an undo step; a gesture or Incarner already owns one. */
export function createChimeraSync(ports: ChimeraSyncPorts) {
  let pending = false;
  const blocked = () =>
    !ports.live() || ports.exploring() || ports.gesturing() || !!ports.app().getState().presentation.transaction;
  const sync = () => syncChimera(ports.host, ports.app());
  const record = async (kind: "graft" | "tear") => {
    if (pending || blocked()) return;
    pending = true;
    try {
      await ports.app().whenIdle();
      if (!ports.host.hybrid || blocked()) return;
      const transaction = ports
        .app()
        .beginTransaction(kind === "graft" ? "Devenir une chimère" : "Arracher une partie");
      await sync();
      await ports.app().commitTransaction(transaction);
    } catch (error) {
      ports.progress(facadeErrorText(error));
    } finally {
      pending = false;
    }
  };
  return { record, sync };
}
