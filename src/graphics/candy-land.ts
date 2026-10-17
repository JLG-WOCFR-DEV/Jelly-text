import * as THREE from "three/webgpu";
import { color, float, mix, positionWorld, pow, sin, smoothstep, uniform } from "three/tsl";
import { CANDY } from "../physics/candy-layout.ts";
import { loadSalon, type SalonDecor } from "./salon.ts";

/**
 * The candy-river diorama: the Blender model (src/assets/candy.glb, loaded on first use) and
 * the rose water flowing down its canal. The ripples move on the simulation clock, so pause and
 * replay freeze and repeat them like the physics current.
 */
export class CandyLand {
  readonly group = new THREE.Group();
  private decor: SalonDecor | null = null;
  private loading: Promise<void> | null = null;
  private readonly flowTime = uniform(0);
  private readonly water: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshPhysicalNodeMaterial>;
  private readonly ground: THREE.Mesh<THREE.CircleGeometry, THREE.MeshStandardNodeMaterial>;
  private active = false;
  private disposed = false;
  private readonly url: string;
  private readonly onLoaded: () => void;

  constructor(url: string, onLoaded: () => void = () => {}) {
    this.url = url; this.onLoaded = onLoaded;
    this.group.name = "jelly-candy";
    this.group.visible = false;
    const { river, base } = CANDY;
    const geometry = new THREE.PlaneGeometry(river.hx * 2, base.hz * 2, 1, 1).rotateX(-Math.PI / 2);
    const material = new THREE.MeshPhysicalNodeMaterial({ roughness: .1, clearcoat: .6, clearcoatRoughness: .08, transparent: true, depthWrite: false });
    // Long ripples travel downstream (+z) at the current's speed, wobbling across the canal.
    const z = positionWorld.z, x = positionWorld.x;
    // Two soft wave trains at slight angles: syrupy, never a graphic zigzag.
    const flow = this.flowTime.mul(river.flow);
    const a = sin(z.sub(flow).mul(46).add(x.mul(11))), b = sin(z.sub(flow.mul(1.3)).mul(29).sub(x.mul(17)).add(1.7));
    const ripple = a.add(b).mul(.25).add(.5);
    const glint = pow(ripple, float(14)).mul(smoothstep(river.hx, river.hx * .5, x.abs()));
    material.colorNode = mix(color("#e8628c"), color("#ff9cc0"), ripple.mul(.35)).add(glint.mul(.18));
    material.opacityNode = float(.72).add(glint.mul(.12));
    this.water = new THREE.Mesh(geometry, material);
    this.water.name = "candy-river";
    this.water.position.y = river.level;
    this.water.renderOrder = 2;
    this.water.receiveShadow = true;
    // A plain sugared-cream ground, like the reference, instead of the veined studio tabletop.
    this.ground = new THREE.Mesh(new THREE.CircleGeometry(4, 64).rotateX(-Math.PI / 2), new THREE.MeshStandardNodeMaterial({ color: "#efdfc7", roughness: .95 }));
    this.ground.name = "candy-ground"; this.ground.position.y = -.0004; this.ground.receiveShadow = true;
    this.group.add(this.water, this.ground);
  }

  /** Shows or hides the diorama; the first showing loads the model. */
  setActive(active: boolean): void {
    this.active = active && !this.disposed;
    this.group.visible = this.active;
    if (this.active && !this.decor && !this.loading) {
      this.loading = loadSalon(this.url).then(decor => {
        if (this.disposed) { decor.dispose(); return; }
        decor.group.name = "jelly-candy-model";
        // The grey studio reflections would wash out the sugar colours.
        decor.group.traverse(node => { if (node instanceof THREE.Mesh) for (const m of [node.material].flat()) if ("envMapIntensity" in m) (m as THREE.MeshStandardMaterial).envMapIntensity = .5; });
        decor.setActive(true);
        this.decor = decor; this.group.add(decor.group);
        this.onLoaded();
      }).catch(() => { this.loading = null; });
    }
  }

  isLoaded(): boolean { return !!this.decor; }

  update(simTime: number, reduced: boolean): void { if (!reduced) this.flowTime.value = simTime; }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.decor?.dispose();
    this.water.geometry.dispose(); this.water.material.dispose();
    this.ground.geometry.dispose(); this.ground.material.dispose();
    this.group.removeFromParent(); this.group.clear();
  }
}
