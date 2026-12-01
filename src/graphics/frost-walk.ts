import * as THREE from "three/webgpu";
import { FROST_SITES, frostFacade, crystalLines, type FrostPattern } from "#sim/frost.ts";
import type { WalkPoint } from "#world/herbarium-placement.ts";
import { TOWN, TOWN_SCALE as K } from "../physics/town-layout.ts";

function crystal(pattern: FrostPattern, color = "#fff5dc"): THREE.LineSegments {
  const points = crystalLines(pattern).flatMap((line) =>
    line
      .slice(1)
      .flatMap((b, i) => [
        ...line[i]!.map((n, j) => (j === 0 ? n - 50 : 50 - n) / 100),
        0,
        ...b.map((n, j) => (j === 0 ? n - 50 : 50 - n) / 100),
        0,
      ]),
  );
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
  return new THREE.LineSegments(geometry, new THREE.LineBasicNodeMaterial({ color }));
}
export function frostLanternModel(lit = true): THREE.Group {
  const g = new THREE.Group(),
    frame = new THREE.MeshStandardNodeMaterial({ color: "#876649", roughness: 0.8 }),
    glass = new THREE.MeshStandardNodeMaterial({
      color: lit ? "#ffe3a6" : "#c7d2cb",
      emissive: lit ? "#e7a658" : "#000000",
      emissiveIntensity: 0.45,
      roughness: 0.55,
    });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.34, 0.62, 6), glass);
  g.add(body);
  for (const y of [-0.37, 0.37]) {
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.39, 0.12, 6), frame);
    cap.position.y = y;
    g.add(cap);
  }
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.035, 6, 16), frame);
  handle.position.y = 0.53;
  g.add(handle);
  const snow = crystal("star");
  snow.scale.setScalar(0.52);
  snow.position.z = 0.3;
  g.add(snow);
  return g;
}
/** Surface decorations only: no solids, water changes, particles or added lights. */
export class FrostWalk {
  readonly group = new THREE.Group();
  private marks = new Map<string, THREE.Group>();
  private lantern = frostLanternModel();
  constructor() {
    this.group.name = "frost-walk";
    this.group.visible = false;
    for (const site of FROST_SITES) {
      const facade = frostFacade(site.id),
        window = new THREE.Group();
      window.position.set(facade.x, facade.y, facade.z + 0.002);
      const snow = crystal(site.pattern);
      snow.scale.setScalar(0.062);
      snow.position.z = 0.001;
      window.add(snow);
      this.group.add(window);
      const mark = new THREE.Group(),
        ink = crystal(site.pattern, "#54644f");
      ink.rotation.x = -Math.PI / 2;
      ink.scale.setScalar(0.065);
      mark.add(ink);
      mark.visible = false;
      this.group.add(mark);
      this.marks.set(site.id, mark);
    }
    this.lantern.name = "frost-ritual-lantern";
    this.lantern.scale.setScalar(0.065);
    this.group.add(this.lantern);
  }
  update(active: boolean, points: readonly WalkPoint[], ritual: boolean): void {
    this.group.visible = active;
    if (!active) return;
    for (const [id, mark] of this.marks) {
      const p = points.find((p) => p.id === id);
      mark.visible = !!p;
      if (p) mark.position.set(p.x, TOWN.base.top * K + 0.004, p.z);
    }
    const tea = points.find((p) => p.id === "tea");
    this.lantern.visible = ritual && !!tea;
    if (tea) this.lantern.position.set(tea.x, TOWN.base.top * K + 0.028, tea.z);
  }
  dispose(): void {
    const materials = new Set<THREE.Material>();
    this.group.traverse((n) => {
      if (n instanceof THREE.Mesh || n instanceof THREE.LineSegments) {
        n.geometry.dispose();
        materials.add(n.material as THREE.Material);
      }
    });
    for (const m of materials) m.dispose();
    this.group.clear();
  }
}
