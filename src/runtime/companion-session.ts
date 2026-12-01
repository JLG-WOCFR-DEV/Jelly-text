import type { EngineHost } from "../engines/host.ts";
import type { SceneDocument } from "../app/index.ts";
import type { BodyEvent, JellyBody } from "../physics/world.ts";
import type { MoodTracker } from "../graphics/mascot-mood.ts";
import type { JellyCueKind } from "../jelly-sound.ts";
import type { CoachSignal } from "../services/coach.ts";
import type { RuntimeUi } from "../ui/runtime-ui.ts";
import { ChallengeTracker } from "../services/challenges.ts";
import { bodyHalfHeight } from "../sdf/field.ts";
import { heightOnSolid } from "../physics/solids.ts";
import { PHYS } from "../constants.ts";
import { waterReaction, WaterSoundCadence } from "../water-reactions.ts";
import { TICKLE } from "../graphics/expression.ts";

export type CompanionSessionPorts = {
  host: Pick<EngineHost, "hybrid">;
  ui: () => Pick<RuntimeUi, "cue" | "announce" | "completeChallenge"> | null;
  document: () => Readonly<SceneDocument>;
  live: () => boolean;
  playing: () => boolean;
  operating: () => boolean;
  exploring: () => boolean;
  reduced: () => boolean;
  mascotBody: () => JellyBody | null;
  transaction: () => string;
  time: () => number;
  pokes: Map<number, number[]>;
  moods: Pick<MoodTracker, "stimulate">;
  ring: (id: number, kind: JellyCueKind, speed?: number) => void;
  swallow: (mascot: number, letter: number) => Promise<void>;
  recordChimera: (kind: "graft" | "tear") => void;
  vibrate: (live: boolean) => void;
};

/** Owns companion reactions, live hints and goals; presentation stays in Chrome. */
export function createCompanionSession(ports: CompanionSessionPorts) {
  const { host, moods, ring } = ports;
  const challenges = new ChallengeTracker();
  let challengeBody = -1,
    lastCoachSample = 0;
  const challengeEvents: ("waterEnter" | "swallow" | "graft")[] = [];
  const hapticFurniture = new Set<string>();
  const waterSound = new WaterSoundCadence();
  const cue = (signal: CoachSignal) => {
    if (ports.live()) ports.ui()?.cue(signal);
  };
  const announce = (text: string) => {
    if (ports.live()) ports.ui()?.announce(text);
  };
  const poke = (id: number) => {
    const time = ports.time();
    const taps = (ports.pokes.get(id) ?? []).filter((tap) => time - tap <= TICKLE.window);
    taps.push(time);
    ports.pokes.set(id, taps);
    const mascot = !!host.hybrid?.world.bodies.find((body) => body.id === id)?.mascot;
    const tickle = mascot && taps.length >= TICKLE.taps;
    if (mascot) moods.stimulate(id, { type: tickle ? "tickle" : "poke" });
    ring(id, tickle ? "giggle" : "tap");
  };
  const onBodyEvent = (event: BodyEvent) => {
    if (event.type === "impact" && ports.live()) {
      const body = ports.mascotBody(),
        world = host.hybrid?.world;
      if (body && body.id === event.id && ports.exploring() && world) {
        const feet = body.py - bodyHalfHeight(body.toSample());
        const furniture = world.solids.find(
          (solid) =>
            solid.surface === "furniture" &&
            Math.abs(feet - (heightOnSolid(solid, body.px, body.pz) ?? -Infinity)) <= 0.006,
        );
        const contact = furniture ? `${event.id}:${furniture.id}` : null;
        if (contact && !hapticFurniture.has(contact)) {
          hapticFurniture.add(contact);
          ports.vibrate(true);
        }
      }
    }
    if (
      (event.type === "waterEnter" || event.type === "swallow" || event.type === "graft") &&
      ports.exploring() &&
      event.id === ports.mascotBody()?.id
    )
      challengeEvents.push(event.type);
    if (event.type === "settled") return;
    const reaction = waterReaction(event, ports.reduced());
    if (reaction) {
      if (reaction.stimulus && host.hybrid?.world.bodies.find((body) => body.id === event.id)?.mascot)
        moods.stimulate(event.id, reaction.stimulus);
      if (waterSound.allow((host.hybrid?.world.water?.ticks ?? 0) * PHYS.step)) ring(event.id, reaction.cue);
      return;
    }
    if (event.type === "waveLift" || event.type === "waveHit" || event.type === "waterEnter") return;
    if (event.type === "swallow") {
      // Clips and exports replay the recorded document command instead.
      if (!ports.playing() && !ports.operating() && event.letter !== undefined)
        void ports.swallow(event.id, event.letter);
      return;
    }
    // A chimera is a little feast; tearing a part off is a small surprise.
    if (event.type === "graft") {
      announce("La lettre fait maintenant partie de la mascotte.");
      moods.stimulate(event.id, { type: "eat" });
      ring(event.id, "gulp");
      ports.recordChimera(event.type);
      return;
    }
    if (event.type === "tear") {
      announce("La lettre est détachée.");
      moods.stimulate(event.id, { type: "poke" });
      ring(event.id, "release");
      ports.recordChimera(event.type);
      return;
    }
    if (event.type === "gulp") moods.stimulate(event.id, { type: "eat" });
    if (event.type === "impact") moods.stimulate(event.id, { type: "impact", speed: event.speed ?? 0 });
    else if (event.type === "launch" || event.type === "grab" || event.type === "release")
      moods.stimulate(event.id, { type: event.type });
    ring(event.id, event.type, event.speed);
  };
  const stepExplore = (now: number, time: number, deltaSeconds: number) => {
    const body = ports.mascotBody();
    if (body && host.hybrid && ports.live()) {
      if (body.id !== challengeBody) {
        challengeBody = body.id;
        challenges.reset();
      }
      const met = challenges.step({
        floor: ports.document().floor,
        hour: ports.document().light.hour,
        live: true,
        time,
        deltaSeconds,
        wading: host.hybrid.world.wading(body),
        px: body.px,
        py: body.py,
        pz: body.pz,
        half: bodyHalfHeight(body.toSample()),
        grounded: host.hybrid.world.grounded(body),
        swimming: host.hybrid.world.swimming(body),
        waveMode: host.hybrid.world.waveMachine.state.effective,
        sample: body.toSample(),
        session: ports.transaction(),
        climbing: body.climbing,
        solids: host.hybrid.world.solids,
        events: challengeEvents.splice(0),
      });
      // Chrome records each first success, announces its toast and celebrates the last goal.
      for (const id of met) if (ports.ui()?.completeChallenge(id)) moods.stimulate(body.id, { type: "tickle" });
    } else challengeEvents.length = 0;
    // Hints watch the embodied mascot four times a second: near the sofa, or swimming.
    if (body && host.hybrid && ports.live() && now - lastCoachSample > 250) {
      lastCoachSample = now;
      ports.ui()?.cue({
        type: "explore",
        x: body.px,
        z: body.pz,
        feet: body.py - bodyHalfHeight(body.toSample()),
        swimming: host.hybrid.world.swimming(body),
        floor: ports.document().floor,
        solids: host.hybrid.world.solids,
      });
    }
  };
  return {
    cue,
    announce,
    poke,
    onBodyEvent,
    stepExplore,
    entered: () => announce("Tu incarnes la mascotte. Échap pour revenir."),
    videoReady: () => announce("Vidéo prête."),
    jump: () => {
      hapticFurniture.clear();
      ports.vibrate(ports.live());
    },
    resetWaterSound: () => waterSound.clear(),
  };
}
