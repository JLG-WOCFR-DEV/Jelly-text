import { Vector3, type PerspectiveCamera } from "three/webgpu";
import type { EngineHost } from "../engines/host.ts";
import type { SceneDocument } from "../app/index.ts";
import type { FaceCues } from "../graphics/expression.ts";
import type { MoodTracker } from "../graphics/mascot-mood.ts";
import type { BodySample } from "../sdf/field.ts";
import { CompanionMemory, companionEnabled, isEvening, type Welcome } from "../services/companion-memory.ts";
import { SceneReader } from "../services/scene-reading.ts";

export type CompanionCuePorts = {
  host: Pick<EngineHost, "hybrid" | "physicalId" | "samples">;
  camera: PerspectiveCamera;
  canvas: HTMLCanvasElement;
  document: () => Readonly<SceneDocument>;
  /** Private memory is consulted only in live mode, outside deterministic clips. */
  live: () => boolean;
  moods: Pick<MoodTracker, "mood" | "seed">;
};

/** What a companion remembers between visits, the welcome it gives and the words it reads, on its own clock. */
export function createCompanionCues(ports: CompanionCuePorts) {
  const { host, camera, canvas, moods, live, document: doc } = ports;
  const memory = new CompanionMemory();
  const seeded = new Set<number>();
  const welcomes = new Map<number, { kind: Welcome; start: number }>();
  const reader = new SceneReader();
  const readingPoint = new Vector3();
  let cueTime = 0,
    cueDt = 0,
    lastMemorySave = -5;
  let evening = isEvening(new Date());
  const save = () => {
    if (!live()) return;
    const now = Date.now();
    evening = isEvening(new Date(now));
    for (const object of doc().objects) {
      const id = host.physicalId(object.id),
        mood = id === null ? undefined : moods.mood(id);
      if (object.companionId && mood) memory.remember(object.companionId, mood, now);
    }
    memory.flush();
    lastMemorySave = cueTime;
  };
  const readingAttention = (id: number) => {
    if (!live() || !companionEnabled("reading")) return undefined;
    const object = doc().objects.find((object) => object.mascot && host.physicalId(object.id) === id);
    return object ? reader.attention(object.mascotShape ?? "drop", cueTime) : undefined;
  };
  const welcomeCue = (id: number): FaceCues["companion"] => {
    if (!live() || !companionEnabled("welcome")) return undefined;
    const welcome = welcomes.get(id);
    if (!welcome) return undefined;
    const age = cueTime - welcome.start;
    if (age >= 4) {
      welcomes.delete(id);
      return undefined;
    }
    return welcome.kind === "yawn" && age < 2
      ? { kind: "yawn", progress: age / 2 }
      : { kind: "hello", progress: Math.min(1, age / 4) };
  };
  const companionCue = (id: number): FaceCues["companion"] => {
    const attention = readingAttention(id);
    if (!attention) return welcomeCue(id);
    const body = host.hybrid?.world.bodies.find((body) => body.id === id);
    if (!body) return undefined;
    const center = readingPoint.set(body.px, body.py, body.pz).project(camera);
    const cx = center.x,
      cy = center.y;
    let x = 0,
      y = 0;
    if (attention.world) {
      const p = readingPoint.fromArray(attention.world).project(camera);
      x = p.x;
      y = p.y;
    } else if (attention.screen) {
      const rect = canvas.getBoundingClientRect();
      x = ((attention.screen.x - rect.left) / rect.width) * 2 - 1;
      y = 1 - ((attention.screen.y - rect.top) / rect.height) * 2;
    }
    return { kind: attention.kind, progress: attention.progress, look: { x: (x - cx) * 2.2, y: (y - cy) * 2.2 } };
  };
  /** Each live frame: companions entering the scene recall their mood and may greet; memory is saved every 5 s. */
  const visit = (raw: readonly BodySample[]) => {
    if (!live()) return;
    const ids = new Set(raw.filter((body) => body.mascot).map((body) => body.id));
    for (const id of seeded)
      if (!ids.has(id)) {
        seeded.delete(id);
        welcomes.delete(id);
      }
    for (const object of doc().objects) {
      const id = host.physicalId(object.id);
      if (!object.mascot || !object.companionId || id === null || seeded.has(id)) continue;
      const entry = memory.enter(object.companionId, Date.now());
      moods.seed(id, entry.mood);
      seeded.add(id);
      if (entry.welcome) welcomes.set(id, { kind: entry.welcome, start: cueTime });
    }
    if (cueTime - lastMemorySave >= 5) save();
  };
  /** New letters are read where they land, if reading is enabled. */
  const readLetters = (text: string, previous: Readonly<SceneDocument>, next: Readonly<SceneDocument>) => {
    if (!live() || !companionEnabled("reading")) return;
    const previousIds = new Set(previous.objects.map((object) => object.id));
    const letters = next.objects.filter((object) => object.char !== "blob" && !previousIds.has(object.id));
    const physical = new Set(letters.map((object) => host.physicalId(object.id)));
    const samples = host.samples().filter((body) => physical.has(body.id));
    if (samples.length)
      reader.submit(
        text,
        [
          samples.reduce((sum, b) => sum + b.px, 0) / samples.length,
          samples.reduce((sum, b) => sum + b.py, 0) / samples.length,
          samples.reduce((sum, b) => sum + b.pz, 0) / samples.length,
        ],
        cueTime,
      );
  };
  return {
    save,
    readingAttention,
    welcomeCue,
    companionCue,
    visit,
    readLetters,
    /** The cue clock runs only in live play, at most 0.1 s a frame. */
    advance: (dt: number) => {
      cueDt = live() ? Math.min(0.1, dt) : 0;
      cueTime += cueDt;
    },
    dt: () => cueDt,
    evening: () => evening,
    /** A resident greets the player as they pass. */
    welcome: (id: number) => {
      welcomes.set(id, { kind: welcomes.get(id)?.kind ?? "hello", start: cueTime });
    },
    /** A restored checkpoint already carries these companions' moods. */
    restored: (ids: Iterable<number>) => {
      seeded.clear();
      for (const id of ids) seeded.add(id);
    },
    clearReading: () => reader.clear(),
    typing: (signal: Parameters<SceneReader["input"]>[0]) => {
      if (live() && companionEnabled("reading")) reader.input(signal, cueTime);
    },
  };
}
