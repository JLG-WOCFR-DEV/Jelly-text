import * as THREE from "three/webgpu";
/** A bug as the village draws it: where it is, the way it heads, its species and whether it flies. */
export type BugMark = {
  x: number;
  y: number;
  z: number;
  heading: number;
  species: string;
  flying: boolean;
  phase: number;
};
const BUGS = 48;
/** Each species takes the colour of its flavour, read from its id; unknown flavours stay a soft praline. */
const FLAVOURS: readonly (readonly [string, string])[] = [
  ["lemon", "#f4dc4a"],
  ["cherry", "#e2384b"],
  ["raspberry", "#d8436f"],
  ["strawberry", "#ef5a7a"],
  ["mint", "#6fd6a8"],
  ["pistachio", "#9ccf6a"],
  ["apple", "#8fd35a"],
  ["anise", "#b5d98a"],
  ["caramel", "#d39242"],
  ["honey", "#e9b440"],
  ["candied", "#e9b440"],
  ["chocolate", "#5b3527"],
  ["cola", "#4a2a1f"],
  ["licorice", "#2b2228"],
  ["cinnamon", "#a5612f"],
  ["nougatine", "#c99a5c"],
  ["nougat", "#e8d2a8"],
  ["icing", "#fbf6f0"],
  ["snow", "#f6f2f4"],
  ["frost", "#cfe9f7"],
  ["violet", "#9c6fd6"],
  ["marshmallow", "#f8d7e6"],
  ["dragee", "#f2c4dc"],
  ["syrup", "#c9486f"],
  ["jam", "#8e3b6a"],
  ["dusk", "#f08a5d"],
  ["royal", "#4f8fd8"],
  ["spun", "#fbe3ef"],
  ["cocoon", "#efe3c8"],
  ["sugar", "#fff3d6"],
];
const tints = new Map<string, THREE.Color>();
const tintOf = (species: string) => {
  let tint = tints.get(species);
  if (!tint) {
    tint = new THREE.Color(FLAVOURS.find(([k]) => species.includes(k))?.[1] ?? "#e2b48c");
    tints.set(species, tint);
  }
  return tint;
};
const GLOW = new THREE.Color("#fff6a0"),
  WHITE = new THREE.Color("#ffffff");
const glows = (species: string) => species === "sugar-firefly";

/** Instanced bodies and wings for the hour's bugs: two draws, wings beating in flight and folded at rest. */
export class VillageBugs {
  readonly group = new THREE.Group();
  private bodies = new THREE.InstancedMesh(
    new THREE.SphereGeometry(1, 10, 8),
    new THREE.MeshStandardNodeMaterial({ roughness: 0.35 }),
    BUGS,
  );
  private wings = new THREE.InstancedMesh(
    new THREE.CircleGeometry(1, 12).rotateX(-Math.PI / 2),
    new THREE.MeshBasicNodeMaterial({ transparent: true, opacity: 0.72, depthWrite: false, side: THREE.DoubleSide }),
    BUGS * 2,
  );
  private mark = new THREE.Object3D();
  private wing = new THREE.Object3D();
  private color = new THREE.Color();
  constructor() {
    for (const mesh of [this.bodies, this.wings]) {
      mesh.frustumCulled = false;
      mesh.count = 0;
      this.group.add(mesh);
    }
    this.group.name = "village-bugs";
  }
  update(bugs: readonly BugMark[], time: number, reduced: boolean) {
    const count = Math.min(BUGS, bugs.length);
    for (let n = 0; n < count; n++) {
      const b = bugs[n]!,
        glow = glows(b.species),
        blink = glow ? 0.6 + 0.4 * Math.max(0, Math.sin(time * 2.2 + b.phase * 3)) : 1;
      this.mark.position.set(b.x, b.y + 0.004, b.z);
      this.mark.rotation.set(0, b.heading, 0);
      this.mark.scale.set(0.0035, 0.003, 0.006 * (glow ? 1 : 1.1));
      this.mark.updateMatrix();
      this.bodies.setMatrixAt(n, this.mark.matrix);
      this.color.copy(tintOf(b.species));
      if (glow) this.color.lerp(GLOW, 0.5).multiplyScalar(1 + blink);
      this.bodies.setColorAt(n, this.color);
      // Wings beat in flight; at rest they lie folded along the back, with a slow twitch.
      const beat = b.flying
        ? reduced
          ? 0.5
          : 0.5 + 0.5 * Math.sin(time * 38 + b.phase * 7)
        : 0.08 + (reduced ? 0 : 0.04 * Math.max(0, Math.sin(time * 0.7 + b.phase)));
      for (const side of [-1, 1]) {
        this.wing.position.copy(this.mark.position);
        this.wing.position.y += 0.0025;
        this.wing.rotation.set(0, b.heading, side * (b.flying ? 0.2 + beat * 1.1 : beat), "YXZ");
        this.wing.translateX(side * 0.0045);
        this.wing.scale.set(0.0048, 1, 0.0042);
        this.wing.updateMatrix();
        this.wings.setMatrixAt(n * 2 + (side > 0 ? 1 : 0), this.wing.matrix);
        this.wings.setColorAt(n * 2 + (side > 0 ? 1 : 0), this.color.copy(tintOf(b.species)).lerp(WHITE, 0.45));
      }
    }
    this.bodies.count = count;
    this.wings.count = count * 2;
    this.bodies.instanceMatrix.needsUpdate = this.wings.instanceMatrix.needsUpdate = true;
    if (this.bodies.instanceColor) this.bodies.instanceColor.needsUpdate = true;
    if (this.wings.instanceColor) this.wings.instanceColor.needsUpdate = true;
  }
  dispose() {
    this.group.traverse((n) => {
      if (n instanceof THREE.Mesh) {
        n.geometry.dispose();
        (n.material as THREE.Material).dispose();
      }
    });
    this.group.removeFromParent();
  }
}
