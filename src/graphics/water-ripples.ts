import { BASIN, basinRadius, inBasin, waterSample } from "../physics/water.ts";
import { submergedFraction } from "../physics/water.ts";
import type { BodySample } from "../sdf/field.ts";

type Ripple = { x: number; z: number; born: number; amplitude: number };
type Track = { x: number; z: number; wet: boolean; last: number };
/** Bounded, simulation-clock wakes. Pause, replay and exports never use wall time. */
export class WaterRipples {
  readonly ripples: Ripple[] = [];
  revision = 0;
  private tracks = new Map<number, Track>();
  private time = -1;
  clear(): void { this.ripples.length = 0; this.tracks.clear(); this.time = -1; this.revision++; }
  update(bodies: readonly BodySample[], time: number, reduced: boolean): void {
    if (time < this.time) this.clear();
    const frozen = time === this.time;
    this.time = time;
    while (this.ripples.length && time - this.ripples[0]!.born > 3) { this.ripples.shift(); this.revision++; }
    const live = new Set<number>();
    for (const body of bodies) {
      live.add(body.id);
      const wet = body.slurp < .8 && inBasin(body.px, body.pz) && submergedFraction(body) > .01;
      const previous = this.tracks.get(body.id);
      const travel = previous ? Math.hypot(body.px - previous.x, body.pz - previous.z) : 0;
      const speed = Math.hypot(body.vx ?? 0, body.vz ?? 0);
      if (wet && previous && (!previous.wet || (time - previous.last > .14 || frozen && travel > .012) && (travel > .003 || !frozen && speed > .025))) {
        this.ripples.push({ x: previous.wet ? previous.x : body.px, z: previous.wet ? previous.z : body.pz, born: time, amplitude: (!previous.wet ? .0045 : .0032 + Math.min(.001, speed * .006)) * (reduced ? .3 : 1) });
        this.revision++;
        if (this.ripples.length > 12) this.ripples.shift();
        previous.last = time;
      }
      this.tracks.set(body.id, { x: body.px, z: body.pz, wet, last: previous?.last ?? time });
    }
    for (const id of this.tracks.keys()) if (!live.has(id)) this.tracks.delete(id);
  }
  sample(x: number, z: number, time: number, reduced: boolean): { height: number; dx: number; dz: number } {
    const result = waterSample(x, z, time, reduced);
    const edge = Math.max(0, Math.min(1, (1 - basinRadius(x, z)) / .08));
    for (const ripple of this.ripples) {
      const age = time - ripple.born;
      if (age < 0 || age > 3) continue;
      const rx = x - ripple.x, rz = z - ripple.z, distance = Math.hypot(rx, rz);
      const width = .025 + age * .012, offset = distance - age * .17;
      const envelope = ripple.amplitude * Math.exp(-age * .9 - offset * offset / (width * width)) * edge;
      const phase = offset * 230, s = Math.sin(phase), c = Math.cos(phase);
      result.height += envelope * s;
      const derivative = envelope * (230 * c - 2 * offset / (width * width) * s) / Math.max(.0001, distance);
      result.dx += derivative * rx; result.dz += derivative * rz;
    }
    result.height = Math.max(BASIN.level - .007, Math.min(BASIN.level + .007, result.height));
    return result;
  }
}
