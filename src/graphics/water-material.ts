import * as THREE from "three/webgpu";
import {
  cameraPosition,
  cameraViewMatrix,
  color,
  cos,
  dot,
  float,
  mix,
  normalize,
  positionWorld,
  pow,
  sin,
  smoothstep,
  transformNormalByViewMatrix,
  vec2,
  vec3,
} from "three/tsl";

type Scalar = THREE.Node<"float">;
type Plane = THREE.Node<"vec2">;
export type WaterBounds = { x0: number; x1: number; z0: number; z1: number };
export type WaterBank = { x0: number; x1: number; z0: number; z1: number };

/** Exposed edges of a rectangle union. Shared reach ends must never become pale banks. */
export function waterBanks(bounds: readonly WaterBounds[]): WaterBank[] {
  const result: WaterBank[] = [];
  for (const b of bounds)
    for (const side of ["x0", "x1", "z0", "z1"] as const) {
      const vertical = side[0] === "x",
        at = b[side],
        direction = side[1] === "0" ? -1 : 1;
      const start = vertical ? b.z0 : b.x0,
        end = vertical ? b.z1 : b.x1;
      const cuts = [...new Set([start, end, ...bounds.flatMap((r) => (vertical ? [r.z0, r.z1] : [r.x0, r.x1]))])]
        .filter((n) => n >= start && n <= end)
        .sort((a, c) => a - c);
      for (let i = 1; i < cuts.length; i++) {
        const low = cuts[i - 1]!,
          high = cuts[i]!,
          mid = (low + high) / 2;
        const x = vertical ? at + direction * 1e-7 : mid,
          z = vertical ? mid : at + direction * 1e-7;
        if (bounds.some((r) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1)) continue;
        result.push(vertical ? { x0: at, x1: at, z0: low, z1: high } : { x0: low, x1: high, z0: at, z1: at });
      }
    }
  return result;
}

// Amplitudes are slopes, so the same waves keep their proportions in a scaled diorama.
// Long swells carry the current; the two shorter waves break up its reflected light.
const WAVES = [
  { x: 0.28, z: 0.96, frequency: 46, slope: 0.32, phase: 0 },
  { x: -0.6, z: 0.8, frequency: 135, slope: 0.24, phase: 1.7 },
  { x: 0.8, z: 0.6, frequency: 320, slope: 0.1, phase: 4.1 },
] as const;

export function currentWaves(p: Plane, travel: Scalar) {
  const q = p.sub(vec2(0, travel));
  let slope: Plane = vec2(0),
    height: Scalar = float(0);
  for (const wave of WAVES) {
    const direction = vec2(wave.x, wave.z);
    const phase = dot(q, direction).mul(wave.frequency).add(wave.phase);
    slope = slope.add(direction.mul(cos(phase).mul(wave.slope)));
    height = height.add(sin(phase).mul(wave.slope / wave.frequency));
  }
  return { slope, height };
}

function roseWater(normal: THREE.Node<"vec3">, crest: Scalar, shore: Scalar) {
  const material = new THREE.MeshPhysicalNodeMaterial({
    name: "rose-water",
    roughness: 0.1,
    metalness: 0,
    ior: 1.333,
    clearcoat: 0.9,
    clearcoatRoughness: 0.045,
    envMapIntensity: 1.3,
    transparent: true,
    depthWrite: false,
  });
  const viewNormal = transformNormalByViewMatrix(normal, cameraViewMatrix);
  material.normalNode = viewNormal;
  material.clearcoatNormalNode = viewNormal;
  const facing = dot(normal, normalize(cameraPosition.sub(positionWorld)))
    .abs()
    .clamp(0, 1);
  const fresnel = pow(float(1).sub(facing), 5);
  // Deeper rose in the channel, pale edges and view-dependent reflections give the
  // water a readable body without another transmission or reflection render pass.
  const body = mix(color("#ab3267"), color("#ef94b6"), shore.mul(0.48).add(crest.mul(0.18)).add(0.18));
  material.colorNode = mix(body, color("#ffe4ee"), pow(crest, 12).mul(0.55)).add(
    color("#ffe4ee").mul(fresnel.mul(0.28)),
  );
  material.roughnessNode = float(0.065).add(float(1).sub(crest).mul(0.065));
  material.opacityNode = float(0.78).add(fresnel.mul(0.16)).sub(shore.mul(0.12));
  return material;
}

/** One continuous field across the three reaches, including both elbows. */
export function riverMaterial(
  time: Scalar,
  options: { scale?: number; speed: number; bounds: readonly WaterBounds[]; bends?: boolean },
) {
  const p = positionWorld.xz.div(options.scale ?? 1),
    travel = float(time).mul(options.speed);
  const forward = currentWaves(p, travel);
  let slope = forward.slope,
    height = forward.height;
  if (options.bends) {
    const across = currentWaves(vec2(p.y, p.x.negate()), travel);
    const turn = smoothstep(-0.1, 0.035, p.y)
      .mul(float(1).sub(smoothstep(0.09, 0.21, p.y)))
      .mul(smoothstep(-0.18, -0.015, p.x));
    slope = mix(slope, vec2(across.slope.y.negate(), across.slope.x), turn);
    height = mix(height, across.height, turn);
  }
  let bankDistanceSquared: Scalar = float(1);
  for (const bank of waterBanks(options.bounds)) {
    const nearest = vec2(p.x.clamp(bank.x0, bank.x1), p.y.clamp(bank.z0, bank.z1));
    const delta = p.sub(nearest);
    bankDistanceSquared = bankDistanceSquared.min(dot(delta, delta));
  }
  const shore = float(1).sub(smoothstep(0.002 ** 2, 0.055 ** 2, bankDistanceSquared));
  const crest = smoothstep(-0.004, 0.006, height);
  return roseWater(normalize(vec3(slope.x.negate(), 1, slope.y.negate())), crest, shore);
}

/** The open sea: the same rose syrup in long, slow swells that flatten with distance, so far water never shimmers. */
export function seaMaterial(time: Scalar, options: { scale: number; speed: number }) {
  const p = positionWorld.xz.div(options.scale),
    waves = currentWaves(p, float(time).mul(options.speed));
  const calm = float(1).sub(smoothstep(1.2, 4.5, cameraPosition.sub(positionWorld).length()));
  const slope = waves.slope.mul(calm.mul(0.85).add(0.15));
  return roseWater(
    normalize(vec3(slope.x.negate(), 1, slope.y.negate())),
    smoothstep(-0.004, 0.006, waves.height).mul(calm),
    float(0),
  );
}

/** Droplet impacts launch expanding rings instead of painting stripes on flat glass. */
export function fountainMaterial(time: Scalar, options: { scale: number; x: number; z: number; radius: number }) {
  const delta = positionWorld.xz.div(options.scale).sub(vec2(options.x, options.z));
  const r = delta.length(),
    direction = delta.div(r.max(0.0005));
  const phase = r.mul(195).sub(float(time).mul(7.5));
  const secondary = r.mul(335).sub(float(time).mul(10.5)).add(1.2);
  const fade = smoothstep(0.004, 0.022, r);
  const slope = direction.mul(cos(phase).mul(0.24).add(cos(secondary).mul(0.065)).mul(fade));
  const crest = sin(phase).mul(0.5).add(0.5).mul(fade);
  const shore = float(1).sub(smoothstep(0.002, 0.035, float(options.radius).sub(r)));
  const material = roseWater(normalize(vec3(slope.x.negate(), 1, slope.y.negate())), crest, shore);
  material.name = "fountain-water";
  return material;
}
