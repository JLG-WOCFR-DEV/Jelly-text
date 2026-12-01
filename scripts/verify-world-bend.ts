// Plan 020, B2: the world bends away from the game camera. The rule (a drop that depends on world z alone),
// the two routes that carry it, the culling it needs, the pointer ray it corrects, and the sight line (B1)
// that must follow it. Checked on the CPU twins and on small scenes whose answers are known.
import * as THREE from "three/webgpu";
import { BEND, WorldBend, worldBend } from "../src/graphics/world-bend.ts";
import { longestAlongZ, sliceAlongZ } from "../src/graphics/slice-geometry.ts";
import { SIGHT, sightLine } from "../src/graphics/sight-line.ts";
import { GAME_CAMERA, bentHorizon, gameCameraRange, tilesAheadBent } from "../src/runtime/game-camera.ts";
import { TILE } from "#world/island.ts";
let assertions = 0;
function assert(ok: unknown, message: string): asserts ok {
  assertions++;
  if (!ok) throw new Error(message);
}
const near = (a: number, b: number, e = 1e-9) => Math.abs(a - b) <= e;

// 1. The rule. Out of play there is no bend at all; in play it eases in and stops exactly on its value.
const bend = new WorldBend(),
  strength = (): number => bend.strength;
assert(strength() === 0 && bend.drop(3) === 0, "out of play nothing drops");
bend.update(0.5, true, 0.05);
assert(strength() > 0 && strength() < BEND.curve, "the bend eases in");
for (let n = 0; n < 200; n++) bend.update(0.5, true, 0.05);
assert(strength() === BEND.curve, "and settles exactly on its value");
assert(bend.drop(0.5) === 0, "nothing drops on the line the camera looks at");
assert(
  near(bend.drop(0.5 + 1), BEND.curve) && near(bend.drop(0.5 - 1), BEND.curve),
  "a metre north or south, the drop is the curve; the bend is the same both ways",
);
assert(near(bend.drop(0.5 + 3), BEND.curve * 9), "and grows with the square of the distance");
// Nothing floats, nothing sinks: the drop knows only the world z, so an object and the ground under it move together.
for (const away of [0.1, 0.5, 1, 3])
  for (const height of [0, 0.05, 0.36]) {
    const ground = new THREE.Vector3(0.7, 0.117, 0.5 + away),
      object = ground.clone().setY(ground.y + height);
    const gap = object.y - bend.drop(object.z) - (ground.y - bend.drop(ground.z));
    assert(
      Math.abs(gap - height) < 1e-12,
      `${away} m away, what stands ${height} m above the ground is drawn ${height} m above it`,
    );
  }
for (let n = 0; n < 200; n++) bend.update(0.5, false, 0.05);
assert(strength() === 0, "it eases out to nothing when play stops");

// 2. The two routes agree. Projected: clip = P·V·M·p + P·V·(0,−drop,0,0). Displaced: clip = P·V·M·(p + M⁻¹·(0,−drop,0,0)).
// Same nodes as the shader, written out with matrices: at 3 m, on a scaled and turned mesh, they differ by less than 5 mm (in fact by rounding).
for (let n = 0; n < 200; n++) bend.update(0, true, 0.05);
const camera = new THREE.PerspectiveCamera(36, 1280 / 860, 0.02, 8),
  range = gameCameraRange(36, 1280 / 860),
  look = new THREE.Vector3(0, 0.153, 0);
camera.position.set(
  0,
  look.y + Math.sin(GAME_CAMERA.pitch) * range.distance,
  Math.cos(GAME_CAMERA.pitch) * range.distance,
);
camera.lookAt(look);
camera.updateMatrixWorld();
const model = new THREE.Matrix4().compose(
    new THREE.Vector3(0.3, 0.02, -0.4),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(0.2, 0.7, -0.1)),
    new THREE.Vector3(1.8, 1.8, 1.8),
  ),
  inverse = model.clone().invert();
const view = camera.matrixWorldInverse,
  projection = camera.projectionMatrix;
let worst = 0;
for (const local of [
  new THREE.Vector3(0, 0, 0),
  new THREE.Vector3(0.5, 0.1, -1.5),
  new THREE.Vector3(-0.4, 0.3, -1.2),
  new THREE.Vector3(0.2, 0.05, 0.3),
]) {
  const world = local.clone().applyMatrix4(model),
    drop = bend.drop(world.z);
  const projected = new THREE.Vector4(world.x, world.y, world.z, 1)
    .applyMatrix4(view)
    .applyMatrix4(projection)
    .add(new THREE.Vector4(0, -drop, 0, 0).applyMatrix4(view).applyMatrix4(projection));
  const moved = new THREE.Vector4(0, -drop, 0, 0).applyMatrix4(inverse),
    displaced = new THREE.Vector4(local.x + moved.x, local.y + moved.y, local.z + moved.z, 1)
      .applyMatrix4(model)
      .applyMatrix4(view)
      .applyMatrix4(projection);
  // Back to metres at that depth: a difference in clip space times the distance, over the lens.
  worst = Math.max(worst, projected.clone().sub(displaced).length());
}
assert(worst < 1e-9, `the projected and the displaced routes land on the same pixel (${worst})`);

// 2b. Nothing floats or sinks by more than 5 mm, three metres away. The bend moves vertices; across a face the drop
// is a straight line between them. A floor of two triangles, 6.4 m long, strays from the curve by decimetres: the
// houses standing on it (finely meshed) would float. Cut into strips, it stays within half a millimetre.
const floorOf = (indexed: boolean) => {
  const g = new THREE.PlaneGeometry(4, 6.4, 1, 1).rotateX(-Math.PI / 2);
  g.setAttribute("uv1", g.getAttribute("uv").clone());
  g.addGroup(0, 3, 0);
  g.addGroup(3, 3, 1);
  return indexed
    ? g
    : (() => {
        const flat = g.toNonIndexed();
        flat.clearGroups();
        flat.addGroup(0, 3, 0);
        flat.addGroup(3, 3, 1);
        return flat;
      })();
};
const place = new THREE.Matrix4().compose(
  new THREE.Vector3(0.3, 0.117, 0.2),
  new THREE.Quaternion(),
  new THREE.Vector3(1, 1, 1),
);
/** The furthest a face lies from the bent surface, sampled across every triangle. */
const strays = (g: THREE.BufferGeometry) => {
  const p = g.getAttribute("position"),
    index = g.getIndex()!,
    v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  let most = 0,
    furthest = 0;
  for (let n = 0; n < index.count; n += 3) {
    for (let c = 0; c < 3; c++) v[c]!.fromBufferAttribute(p, index.getX(n + c)).applyMatrix4(place);
    for (const [a, b, c] of [
      [1 / 3, 1 / 3, 1 / 3],
      [0.5, 0.5, 0],
      [0, 0.5, 0.5],
      [0.5, 0, 0.5],
      [0.8, 0.1, 0.1],
      [0.1, 0.8, 0.1],
      [0.1, 0.1, 0.8],
    ] as const) {
      const zHere = v[0]!.z * a + v[1]!.z * b + v[2]!.z * c,
        drawn = bend.drop(v[0]!.z) * a + bend.drop(v[1]!.z) * b + bend.drop(v[2]!.z) * c,
        off = Math.abs(drawn - bend.drop(zHere));
      if (off > most) {
        most = off;
        furthest = Math.abs(zHere);
      }
    }
  }
  return { most, furthest };
};
const area = (g: THREE.BufferGeometry) => {
  const p = g.getAttribute("position"),
    index = g.getIndex()!,
    a = new THREE.Vector3(),
    b = new THREE.Vector3(),
    c = new THREE.Vector3();
  let sum = 0;
  for (let n = 0; n < index.count; n += 3) {
    a.fromBufferAttribute(p, index.getX(n));
    b.fromBufferAttribute(p, index.getX(n + 1));
    c.fromBufferAttribute(p, index.getX(n + 2));
    sum += b.sub(a).cross(c.sub(a)).length() / 2;
  }
  return sum;
};
for (const indexed of [true, false]) {
  const floor = floorOf(indexed),
    whole = floor.clone();
  if (!whole.getIndex()) whole.setIndex([...Array(6).keys()]);
  assert(
    longestAlongZ(floor, place) > 6 && strays(whole).most > 0.2,
    `a floor of two triangles strays from the curve by ${(strays(whole).most * 100).toFixed(0)} cm`,
  );
  const added = sliceAlongZ(floor, place, BEND.span),
    after = strays(floor);
  assert(
    added > 100 && longestAlongZ(floor, place) <= BEND.span + 1e-6,
    `cut into strips, no face runs further than ${BEND.span * 100} cm north to south (${added} triangles added)`,
  );
  assert(
    after.most <= BEND.curve * (BEND.span / 2) ** 2 + 1e-6 && after.most < 0.005,
    `and none strays from the curve by more than ${(BEND.curve * (BEND.span / 2) ** 2 * 1000).toFixed(1)} mm (${(after.most * 1000).toFixed(2)} mm), three metres away included`,
  );
  assert(near(area(floor), 4 * 6.4, 1e-6), "the surface is the same one: its area has not changed");
  // Every attribute follows: the lightmap coordinates are still those of the place.
  const p = floor.getAttribute("position"),
    uv = floor.getAttribute("uv1");
  let uvOff = 0,
    up = 0;
  const normal = floor.getAttribute("normal");
  for (let i = 0; i < p.count; i++) {
    uvOff = Math.max(
      uvOff,
      Math.abs(uv.getX(i) - (p.getX(i) / 4 + 0.5)),
      Math.abs(uv.getY(i) - (0.5 - p.getZ(i) / 6.4)),
    );
    up = Math.max(up, Math.abs(normal.getY(i) - 1));
  }
  assert(uvOff < 1e-6 && up < 1e-6, "lightmap coordinates and normals are interpolated along the cuts");
  // No crack: along the diagonal the two triangles share, the cut points are the very same.
  const points = new Map<string, number>();
  for (let i = 0; i < p.count; i++) {
    const key = `${p.getX(i)},${p.getY(i)},${p.getZ(i)}`;
    points.set(key, (points.get(key) ?? 0) + 1);
  }
  const onDiagonal = [...points.keys()].filter((key) => {
    const [x, , z] = key.split(",").map(Number);
    return Math.abs(x! / 4 + z! / 6.4) < 1e-5 && Math.abs(z!) < 3.2 - 1e-5;
  });
  assert(
    onDiagonal.length > 50 &&
      (indexed ? onDiagonal.every((key) => points.get(key) === 1) : onDiagonal.every((key) => points.get(key) === 2)),
    indexed
      ? "an indexed mesh shares each cut point between the two triangles"
      : "a mesh without index gets the same point twice, to the last bit",
  );
  const groups = floor.groups;
  assert(
    groups.length === 2 &&
      groups[0]!.start === 0 &&
      groups[0]!.count + groups[1]!.count === floor.getIndex()!.count &&
      groups[1]!.start === groups[0]!.count,
    "the draw groups (one per material) follow their triangles",
  );
  assert(sliceAlongZ(floor, place, BEND.span) === 0, "cut once, there is nothing left to cut");
}
{
  const small = new THREE.SphereGeometry(0.04, 12, 8),
    before = small.getAttribute("position");
  assert(
    sliceAlongZ(small, place, BEND.span) === 0 && small.getAttribute("position") === before,
    "a finely meshed object is left exactly as it is",
  );
}
// Through the bend itself: a town floor is cut where it stands, an instanced mesh is not touched.
{
  const town = new THREE.Group(),
    slab = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.1, 1.8), new THREE.MeshStandardMaterial({ name: "Base" })),
    many = new THREE.InstancedMesh(new THREE.PlaneGeometry(3, 3), new THREE.MeshBasicNodeMaterial(), 2);
  slab.name = "base";
  town.scale.setScalar(1.8);
  town.add(slab, many);
  const flatAudit = () => {
    const scene2 = new THREE.Scene();
    scene2.add(town);
    scene2.updateMatrixWorld(true);
    return bend.audit(scene2);
  };
  let seen = flatAudit();
  assert(
    seen.longestIn === "base" && seen.strays > 0.005,
    `the audit finds the face that would stray (${(seen.strays * 1000).toFixed(0)} mm in ${seen.longestIn})`,
  );
  const count = many.geometry.getAttribute("position").count;
  assert(
    bend.tessellate(town) > 50 && many.geometry.getAttribute("position").count === count,
    "the bend cuts still decor and leaves instanced meshes alone",
  );
  seen = flatAudit();
  assert(
    seen.longest <= BEND.span + 1e-6 && seen.strays < 0.001,
    `after which nothing drawn strays by more than ${(seen.strays * 1000).toFixed(2)} mm`,
  );
  assert(bend.tessellate(town) === 0, "a geometry is cut once");
}

// 3. Dressing: every material met is bent once; transmissive ones move their vertices and keep true shadows.
const scene = new THREE.Scene(),
  box = new THREE.BoxGeometry(0.1, 0.1, 0.1);
const classic = new THREE.MeshStandardMaterial({ name: "Icing" }),
  node = new THREE.MeshStandardNodeMaterial({ name: "Land" }),
  gel = new THREE.MeshPhysicalNodeMaterial({ name: "Gel", transmission: 1 }),
  glass = new THREE.MeshPhysicalMaterial({ name: "Sweet", transmission: 0.38 });
[classic, node, gel, glass].forEach((material, n) => {
  const mesh = new THREE.Mesh(box, material);
  mesh.name = `mesh-${n}`;
  mesh.position.set(n * 0.2 - 0.3, 0.17, 0);
  scene.add(mesh);
});
scene.updateMatrixWorld(true);
const slots = (m: THREE.Material) =>
  m as unknown as {
    setupModelViewProjection?: unknown;
    vertexNode?: unknown;
    positionNode?: { isNode?: boolean };
    castShadowPositionNode?: { isNode?: boolean };
    receivedShadowPositionNode?: { isNode?: boolean };
  };
const versions = [classic, node, gel, glass].map((m) => m.version);
bend.dress(scene, camera);
assert(
  Object.hasOwn(classic, "setupModelViewProjection") &&
    Object.hasOwn(node, "setupModelViewProjection") &&
    slots(classic).setupModelViewProjection === slots(node).setupModelViewProjection,
  "opaque materials, classic or node, are bent at the projection, by one and the same rule",
);
assert(
  !slots(classic).positionNode && !slots(classic).vertexNode && !slots(node).vertexNode,
  "their world position stays true, and `vertexNode` stays free: three would rebuild the view position from it",
);
assert(
  Object.keys(classic).includes("setupModelViewProjection"),
  "on a classic material the rule is a plain property, which three copies onto the node material it builds",
);
assert(
  slots(gel).positionNode?.isNode &&
    slots(gel).castShadowPositionNode?.isNode &&
    slots(gel).receivedShadowPositionNode?.isNode &&
    !Object.hasOwn(gel, "setupModelViewProjection"),
  "the gel moves its vertices, so its refraction samples the bent picture; it casts and receives shadows where it truly is",
);
assert(
  slots(glass).positionNode?.isNode && slots(glass).castShadowPositionNode?.isNode,
  "so does a classic transmissive material",
);
assert(
  [classic, node, gel, glass].every((m, n) => m.version === versions[n]! + 1),
  "each is rebuilt once",
);
bend.dress(scene, camera);
assert(
  [classic, node, gel, glass].every((m, n) => m.version === versions[n]! + 1),
  "and not again",
);
let audit = bend.audit(scene);
assert(
  audit.materials === 4 && audit.projected === 2 && audit.displaced === 2 && !audit.missing.length,
  "the audit finds every drawn material bent",
);
const late = new THREE.Mesh(box, new THREE.MeshBasicNodeMaterial({ name: "Late" }));
late.name = "late";
scene.add(late);
scene.updateMatrixWorld(true);
audit = bend.audit(scene);
assert(audit.missing.length === 1 && audit.missing[0] === "late/Late", "and names the one that is not");
bend.dress(scene, camera);
assert(!bend.audit(scene).missing.length, "the next frame bends it");

// 4. Culling. A tree far ahead stands above the camera's true frustum; the bend drops it into the picture.
const frustum = new THREE.Frustum().setFromProjectionMatrix(
  new THREE.Matrix4().multiplyMatrices(projection, view),
  camera.coordinateSystem,
);
const far = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), new THREE.MeshBasicNodeMaterial());
far.name = "far";
// Find a place straight ahead that the flat camera cannot see but the bent one can.
let ahead = 0;
for (let d = 0.6; d < 1.6; d += 0.01) {
  const flat = new THREE.Sphere(new THREE.Vector3(0, 0.15, -d), 0.03),
    bent = new THREE.Sphere(new THREE.Vector3(0, 0.15 - bend.drop(-d), -d), 0.03);
  if (!frustum.intersectsSphere(flat) && frustum.intersectsSphere(bent)) {
    ahead = d;
    break;
  }
}
assert(ahead > 0, "there is a band ahead that only the bent world shows");
far.position.set(0, 0.15, -ahead);
scene.add(far);
scene.updateMatrixWorld(true);
assert(far.frustumCulled && !frustum.intersectsObject(far), `${ahead.toFixed(2)} m ahead, three would cull the object`);
bend.dress(scene, camera);
assert(!far.frustumCulled, "in play it is drawn all the same");
const behind = new THREE.Mesh(box, new THREE.MeshBasicNodeMaterial());
behind.position.set(0, 0.15, 6);
scene.add(behind);
scene.updateMatrixWorld(true);
bend.dress(scene, camera);
assert(behind.frustumCulled, "what stays out of the picture is still culled");
far.visible = false;
bend.dress(scene, camera);
assert(far.frustumCulled, "a hidden object gets its culling back");
far.visible = true;
bend.dress(scene, camera);
assert(!far.frustumCulled, "shown again, it is drawn again");
for (let n = 0; n < 200; n++) bend.update(0, false, 0.05);
bend.dress(scene, camera);
assert(far.frustumCulled && bend.audit(scene).unculled === 0, "when play stops, three culls as before");
for (let n = 0; n < 200; n++) bend.update(0, true, 0.05);

// 5. The pointer. Things are seen lower than they stand; the ray is lifted so that it finds them where they stand.
// Picked through the same code as the game's pointer, against a floor and against bodies up to the horizon.
const ground = 0.117,
  floor = (ray: THREE.Ray) => {
    const hit = ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -ground), new THREE.Vector3());
    return hit ? { x: hit.x, y: hit.y, z: hit.z } : null;
  };
for (const [x, z] of [
  [0, -0.2],
  [0.3, -0.6],
  [-0.4, -0.9],
  [0.2, -1.2],
  [0.1, 0.2],
  [0, 0],
] as const) {
  const truly = new THREE.Vector3(x, ground, z),
    seen = truly.clone().setY(ground - bend.drop(z));
  const ray = new THREE.Ray(camera.position.clone(), seen.clone().sub(camera.position).normalize()),
    straight = floor(ray.clone())!,
    hit = bend.cast(ray, floor);
  // Towards the horizon the ray grazes the ground and a millimetre on screen is centimetres on the ground: the tolerance follows.
  const allowed = Math.abs(z) > 1 ? 0.05 : 1e-4;
  assert(
    hit && Math.hypot(hit.x - x, hit.z - z) < allowed,
    `a point of the ground at z ${z} is found where it stands, within ${allowed * 1000} mm (${hit ? Math.hypot(hit.x - x, hit.z - z) : "missed"})`,
  );
  if (Math.abs(z) > 0.5)
    assert(
      Math.hypot(straight.x - x, straight.z - z) > 0.05,
      `where the straight ray landed ${(Math.hypot(straight.x - x, straight.z - z) * 100).toFixed(0)} cm away`,
    );
}
const sphereAt = (centre: THREE.Vector3, radius: number) => (ray: THREE.Ray) => {
  const hit = ray.intersectSphere(new THREE.Sphere(centre, radius), new THREE.Vector3());
  return hit ? { x: hit.x, y: hit.y, z: hit.z } : null;
};
for (const [x, z, level] of [
  [0.2, -0.8, ground],
  [-0.3, -0.5, ground],
  [0, -1.1, ground],
  [0.25, -0.7, ground + TILE],
  [0, 0.15, ground],
] as const) {
  const body = new THREE.Vector3(x, level + 0.036, z),
    radius = 0.036,
    seen = body.clone().setY(body.y - bend.drop(z));
  // Clicked off centre, a third of the way to the body's edge.
  const aim = seen.clone().add(new THREE.Vector3(radius / 3, radius / 3, 0)),
    ray = new THREE.Ray(camera.position.clone(), aim.sub(camera.position).normalize());
  const pointer = ray.clone(),
    straight = sphereAt(body, radius)(ray.clone()),
    hit = bend.cast(ray, sphereAt(body, radius));
  assert(hit, `the body at z ${z} is picked where it is seen`);
  // The point touched, drawn where the bend shows it, lies under the pointer.
  const off = pointer.distanceToPoint(new THREE.Vector3(hit.x, hit.y - bend.drop(hit.z), hit.z));
  assert(off < 0.001, `and touched under the pointer (${(off * 1000).toFixed(2)} mm off)`);
  if (z < -0.6) assert(!straight, "the straight ray missed it altogether");
}
// The nearer of two bodies under the pointer is the one picked.
{
  const front = new THREE.Vector3(0, ground + 0.036, -0.4),
    back = new THREE.Vector3(0, ground + 0.036, -0.52),
    seen = front.clone().setY(front.y - bend.drop(front.z)),
    ray = new THREE.Ray(camera.position.clone(), seen.sub(camera.position).normalize());
  const both = (r: THREE.Ray) => {
    const a = sphereAt(front, 0.036)(r),
      b = sphereAt(back, 0.036)(r);
    return a && b
      ? a.z > b.z
        ? { ...a, who: "front" }
        : { ...b, who: "back" }
      : a
        ? { ...a, who: "front" }
        : b
          ? { ...b, who: "back" }
          : null;
  };
  assert(bend.cast(ray, both)?.who === "front", "of two bodies in a row, the pointer picks the one in front");
}
{
  const ray = new THREE.Ray(camera.position.clone(), new THREE.Vector3(0, -0.7, -0.7).normalize()),
    copy = ray.clone();
  assert(
    new WorldBend().cast(ray, floor) !== null && ray.origin.equals(copy.origin),
    "with no bend the ray is cast as it is",
  );
}
{
  const ray = new THREE.Ray(camera.position.clone(), new THREE.Vector3(0, 0.5, -0.5).normalize()),
    y = ray.origin.y;
  assert(
    bend.cast(ray, floor) === null && ray.origin.y === y,
    "a pointer on the sky picks nothing, and the ray is given back as it was",
  );
}

// 6. The sight line follows the bend (the shared instances, as in the game). An occluder is where the eye sees it.
const body = { px: 0, py: ground + 0.036, pz: 0, radius: 0.045, foot: 0.036 };
for (let n = 0; n < 200; n++) worldBend.update(0, true, 0.05);
sightLine.update(camera, body);
const eye = camera.position.clone(),
  centre = new THREE.Vector3(0, body.py, 0),
  alongLine = centre.clone().sub(eye).normalize();
const onLine = (fromPlayer: number) => centre.clone().addScaledVector(alongLine, -fromPlayer);
const seenAt = onLine(0.6),
  trulyAt = seenAt.clone().setY(seenAt.y + worldBend.drop(seenAt.z));
assert(worldBend.drop(seenAt.z) > 0.03, "0.6 m up the line of sight, the bend moves things by centimetres");
assert(
  near(sightLine.cutAt(trulyAt), 1 - SIGHT.ghost, 1e-6),
  "decor seen on the line of sight opens, though it truly stands above it",
);
assert(
  sightLine.cutAt(seenAt) < 1 - SIGHT.ghost,
  "decor that truly stands on the line is seen below it, and is cut less or not at all",
);
// Worn by the mesh that is seen in the way, found by the probe along the arched line.
const roofs = new THREE.Group(),
  inTheWay = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.004, 0.3), new THREE.MeshStandardMaterial({ name: "Roof" })),
  aside = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.004, 0.02), new THREE.MeshStandardMaterial({ name: "Aside" }));
inTheWay.name = "seen-in-the-way";
inTheWay.position.copy(trulyAt);
aside.name = "truly-on-the-line";
aside.position.copy(seenAt);
roofs.add(inTheWay, aside);
roofs.updateMatrixWorld(true);
sightLine.watch(roofs);
sightLine.forget();
let probe = sightLine.probe(camera, body.radius);
assert(
  probe.raw === 0 && probe.seen === 0 && probe.why === "seen-in-the-way/Roof",
  `the probe follows the bend: the roof seen in the way hides the player (${probe.raw}, ${probe.why})`,
);
inTheWay.visible = false;
sightLine.forget();
assert(
  sightLine.probe(camera, body.radius).raw === 1,
  "a small thing that truly stands on the straight line is seen below it, and hides nothing",
);
inTheWay.visible = true;
sightLine.forget();
sightLine.veil(inTheWay);
for (let n = 0; n < 4; n++) sightLine.update(camera, body);
assert(sightLine.wearing.includes("seen-in-the-way"), "that roof wears the cut");
sightLine.forget();
probe = sightLine.probe(camera, body.radius);
assert(probe.raw === 0 && probe.seen === 1, "and the player is seen through it");
sightLine.unveil(roofs);

// 7. What the bend shows. The ground rolls away: more tiles before the top edge, and a horizon where it turns over.
const flatAhead = GAME_CAMERA.ahead,
  bentAhead = tilesAheadBent(range.distance, 36, BEND.curve),
  horizon = bentHorizon(range.distance, 36, BEND.curve);
assert(near(tilesAheadBent(range.distance, 36, 0), flatAhead, 1e-6), "with no bend, the same eight tiles as B1");
assert(
  horizon.tiles > flatAhead && horizon.fromTop > 0 && horizon.fromTop < 0.08,
  `the horizon shows just under the top edge (${(horizon.fromTop * 100).toFixed(1)} % of the picture's height, ${horizon.tiles.toFixed(1)} tiles away)`,
);
assert(Number.isNaN(bentAhead) || bentAhead > flatAhead, "past the horizon the top edge meets no ground");
const phone = gameCameraRange(42, 390 / 844),
  phoneHorizon = bentHorizon(phone.distance, 42, BEND.curve);
assert(
  phoneHorizon.fromTop > horizon.fromTop && phoneHorizon.fromTop < 0.2,
  `an upright phone shows it lower (${(phoneHorizon.fromTop * 100).toFixed(1)} %)`,
);
assert(bentHorizon(range.distance, 36, 0.05).fromTop < 0, "a faint bend leaves the horizon above the picture");

console.log(
  `verify-world-bend: ${assertions} assertions passed; curve ${BEND.curve} per metre, ${(BEND.curve * 100).toFixed(0)} cm of drop a metre away; horizon ${horizon.tiles.toFixed(1)} tiles ahead, ${(horizon.fromTop * 100).toFixed(1)} % under the top edge (phone ${(phoneHorizon.fromTop * 100).toFixed(1)} %); band only the bend shows from ${ahead.toFixed(2)} m (${(ahead / TILE).toFixed(1)} tiles)`,
);
