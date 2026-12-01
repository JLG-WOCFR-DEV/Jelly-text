import * as THREE from "three/webgpu";

/** Where the mascot that carries the tool stands, which way it faces, and how wide it is. */
export type Carrier = { x: number; y: number; z: number; yaw: number; radius: number };
/** How a tool moves in the hand: a turn round the hand, a lean forward (negative: back), a lift, in radians and metres. */
export type Swing = { turn: number; tilt: number; lift: number };
type Key = readonly [at: number, turn: number, tilt: number, lift: number];

/**
 * One gesture per tool, as key poses over its duration (seconds): the cast, the sweep of the net, the dig,
 * the pour. Each starts and ends at rest, so a gesture cut short or played twice never leaves the tool askew.
 */
export const GESTURES: Readonly<Record<string, { seconds: number; keys: readonly Key[] }>> = {
  // Back over the shoulder, then whipped forward.
  rod: {
    seconds: 0.55,
    keys: [
      [0, 0, 0, 0],
      [0.3, 0, -1.15, 0.004],
      [0.58, 0, 0.75, 0],
      [1, 0, 0, 0],
    ],
  },
  // Drawn back to the side, swept across the front and down.
  net: {
    seconds: 0.5,
    keys: [
      [0, 0, 0, 0],
      [0.25, -0.9, -0.3, 0.004],
      [0.6, 1.25, 1.1, -0.006],
      [1, 0, 0, 0],
    ],
  },
  // Raised, driven into the ground, levered back.
  shovel: {
    seconds: 0.5,
    keys: [
      [0, 0, 0, 0],
      [0.28, 0, -0.5, 0.012],
      [0.55, 0, 1.3, -0.02],
      [1, 0, 0, 0],
    ],
  },
  // Tipped forward and held while the water runs.
  "watering-can": {
    seconds: 0.9,
    keys: [
      [0, 0, 0, 0],
      [0.22, 0, 0.95, 0.004],
      [0.78, 0, 0.95, 0.004],
      [1, 0, 0, 0],
    ],
  },
};
const REST: Swing = { turn: 0, tilt: 0, lift: 0 };
const ease = (t: number): number => t * t * (3 - 2 * t);

/**
 * The tool's pose `age` seconds into its gesture. At rest before it starts, once it is over, for a tool
 * without a gesture, and whenever motion is reduced (`age` null).
 */
export function toolSwing(tool: string, age: number | null): Swing {
  const gesture = GESTURES[tool];
  if (!gesture || age === null || age <= 0 || age >= gesture.seconds) return REST;
  const u = age / gesture.seconds,
    next = gesture.keys.findIndex((key) => key[0] >= u),
    from = gesture.keys[next - 1]!,
    to = gesture.keys[next]!;
  const k = ease((u - from[0]) / (to[0] - from[0]));
  return {
    turn: from[1] + (to[1] - from[1]) * k,
    tilt: from[2] + (to[2] - from[2]) * k,
    lift: from[3] + (to[3] - from[3]) * k,
  };
}

const caramel = "#c98f52",
  steel = "#cfd6dc",
  cream = "#f6efe4",
  mint = "#7fc4c0";
/** Each tool modelled with its grip at the origin and its length along +y, in metres. */
function model(tool: string): THREE.Group {
  const group = new THREE.Group(),
    wood = new THREE.MeshStandardNodeMaterial({ color: caramel, roughness: 0.6 });
  const part = (geometry: THREE.BufferGeometry, material: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    group.add(mesh);
    return mesh;
  };
  if (tool === "rod") {
    part(new THREE.CylinderGeometry(0.0016, 0.003, 0.12, 8), wood, 0, 0.06, 0);
    part(
      new THREE.SphereGeometry(0.0034, 10, 8),
      new THREE.MeshStandardNodeMaterial({ color: "#f05e89", roughness: 0.3 }),
      0,
      0.121,
      0,
    );
    part(
      new THREE.CylinderGeometry(0.0034, 0.0034, 0.008, 10),
      new THREE.MeshStandardNodeMaterial({ color: steel, roughness: 0.35, metalness: 0.4 }),
      0,
      0.012,
      0.004,
    );
  } else if (tool === "net") {
    part(new THREE.CylinderGeometry(0.0018, 0.0022, 0.075, 8), wood, 0, 0.0375, 0);
    // The hoop stands upright, facing forward.
    part(
      new THREE.TorusGeometry(0.019, 0.0016, 8, 28),
      new THREE.MeshStandardNodeMaterial({ color: cream, roughness: 0.5 }),
      0,
      0.094,
      0,
    );
    // The bag hangs behind the hoop, open towards the front.
    const bag = part(
      new THREE.ConeGeometry(0.019, 0.034, 20, 1, true),
      new THREE.MeshStandardNodeMaterial({
        color: cream,
        roughness: 0.9,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.72,
      }),
      0,
      0.094,
      -0.017,
    );
    bag.rotation.x = -Math.PI / 2;
  } else if (tool === "shovel") {
    part(new THREE.CylinderGeometry(0.002, 0.002, 0.07, 8), wood, 0, 0.035, 0);
    part(new THREE.BoxGeometry(0.012, 0.003, 0.004), wood, 0, 0.002, 0);
    // A spade: square shoulders, pointed tip, carried blade up.
    const outline = new THREE.Shape([
      new THREE.Vector2(-0.0105, 0),
      new THREE.Vector2(0.0105, 0),
      new THREE.Vector2(0.0105, 0.017),
      new THREE.Vector2(0, 0.031),
      new THREE.Vector2(-0.0105, 0.017),
    ]);
    const blade = part(
      new THREE.ExtrudeGeometry(outline, { depth: 0.0026, bevelEnabled: false }).translate(0, 0, -0.0013),
      new THREE.MeshStandardNodeMaterial({ color: steel, roughness: 0.3, metalness: 0.5 }),
      0,
      0.069,
      0,
    );
    blade.rotation.x = 0.12;
  } else if (tool === "watering-can") {
    const enamel = new THREE.MeshStandardNodeMaterial({ color: mint, roughness: 0.35 });
    part(new THREE.CylinderGeometry(0.012, 0.013, 0.019, 18), enamel, 0, 0.012, 0);
    const spout = part(new THREE.CylinderGeometry(0.0022, 0.0034, 0.024, 8), enamel, 0, 0.02, 0.018);
    spout.rotation.x = 1.05;
    part(new THREE.CylinderGeometry(0.0052, 0.0038, 0.003, 12), enamel, 0, 0.0262, 0.0285).rotation.x = 1.05;
    const handle = part(new THREE.TorusGeometry(0.009, 0.0016, 8, 16, Math.PI), enamel, 0, 0.014, -0.012);
    handle.rotation.set(0, Math.PI / 2, -Math.PI / 2);
  }
  return group;
}

/**
 * The tool in the mascot's hand: carried at its right side, leaning a little forward, and swung when it works.
 * Plain small meshes, one set per tool, made the first time the tool is held.
 */
export class HeldTool {
  readonly group = new THREE.Group();
  private readonly hand = new THREE.Group();
  private readonly models = new Map<string, THREE.Group>();
  private shown: string | null = null;
  /** The swing being shown, for recettes: turn, lean and lift. */
  pose = "";
  /** How far each tool leans forward at rest. */
  private static readonly lean: Readonly<Record<string, number>> = {
    rod: 0.55,
    net: 0.3,
    shovel: 0.2,
    "watering-can": 0,
  };
  constructor() {
    this.group.name = "village-held-tool";
    this.group.visible = false;
    this.group.add(this.hand);
  }

  /**
   * Each frame: who carries which tool (`null`: empty hands), how long ago its gesture started (`null`: none,
   * or motion reduced), and whether the line is out, which keeps the rod pointed at the water.
   */
  update(carried: (Carrier & { tool: string }) | null, gestureAge: number | null, lineOut: boolean): void {
    this.group.visible = !!carried;
    if (!carried) {
      this.pose = "";
      return;
    }
    if (this.shown !== carried.tool) {
      for (const [, other] of this.models) other.visible = false;
      let tool = this.models.get(carried.tool);
      if (!tool) {
        tool = model(carried.tool);
        this.models.set(carried.tool, tool);
        this.hand.add(tool);
      }
      tool.visible = true;
      this.shown = carried.tool;
    }
    const swing = toolSwing(carried.tool, gestureAge),
      lean = HeldTool.lean[carried.tool] ?? 0;
    this.pose = `${swing.turn.toFixed(2)},${swing.tilt.toFixed(2)},${swing.lift.toFixed(3)}`;
    this.group.position.set(carried.x, carried.y, carried.z);
    this.group.rotation.set(0, carried.yaw, 0);
    // The right hand: facing +z, that is towards -x. Low on the flank, a little forward.
    this.hand.position.set(-carried.radius * 0.92, -carried.radius * 0.25 + swing.lift, carried.radius * 0.3);
    // Splayed a little away from the body, so the tool reads from the camera above.
    this.hand.rotation.set(lean + swing.tilt + (lineOut && carried.tool === "rod" ? 0.45 : 0), swing.turn, 0.24, "YXZ");
  }
  dispose(): void {
    this.group.traverse((node) => {
      if (node instanceof THREE.Mesh) {
        node.geometry.dispose();
        (node.material as THREE.Material).dispose();
      }
    });
    this.group.removeFromParent();
  }
}
