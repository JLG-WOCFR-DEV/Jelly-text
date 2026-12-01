import * as THREE from "three/webgpu";

/**
 * Cuts every triangle that runs further than `span` north to south into strips, in place. A bend applied
 * per vertex is only as fine as the mesh: across a triangle the drop is interpolated in a straight line,
 * and a floor made of two triangles sinks as one slab. Cut at world planes z = n·span, no piece strays from
 * the true curve by more than curve·(span/2)².
 *
 * Every attribute is interpolated along the cut edges (lightmap coordinates, colours, normals), so the
 * surface is the same one, flat. A cut point is worked out from the edge's lower end towards its higher
 * one: two triangles sharing an edge get the very same point. Returns the number of triangles added.
 */
export function sliceAlongZ(geometry: THREE.BufferGeometry, world: THREE.Matrix4, span: number): number {
  const position = geometry.getAttribute("position");
  if (!position || Object.keys(geometry.morphAttributes).length) return 0;
  const e = world.elements,
    zOf = (i: number): number =>
      e[2]! * position.getX(i) + e[6]! * position.getY(i) + e[10]! * position.getZ(i) + e[14]!;
  const index = geometry.getIndex(),
    corners = index ? index.count : position.count,
    at = (n: number): number => (index ? index.getX(n) : n);
  // Positions are single floats: a strip already cut measures `span` give or take a rounding, and is not cut again.
  const slack = span * 1e-4;
  let long = false;
  for (let n = 0; n + 2 < corners && !long; n += 3) {
    const a = zOf(at(n)),
      b = zOf(at(n + 1)),
      c = zOf(at(n + 2));
    long = Math.max(a, b, c) - Math.min(a, b, c) > span + slack;
  }
  if (!long) return 0;

  const names = Object.keys(geometry.attributes),
    sources = names.map((name) => geometry.getAttribute(name)),
    sizes = sources.map((source) => source.itemSize);
  /** Attribute values of the vertices made by the cuts, per attribute; vertex `position.count + k` is the k-th of them. */
  const made: number[][] = names.map(() => []),
    zs: number[] = [];
  const z = (i: number): number => (i < position.count ? zOf(i) : zs[i - position.count]!);
  const value = (which: number, i: number, component: number): number =>
    i < position.count
      ? sources[which]!.getComponent(i, component)
      : made[which]![(i - position.count) * sizes[which]! + component]!;
  const cuts = new Map<string, number>();
  /** The vertex where edge a–b crosses the plane, shared by every triangle that has this edge. */
  const cut = (a: number, b: number, plane: number, level: number): number => {
    const low = z(a) <= z(b) ? a : b,
      high = low === a ? b : a,
      key = index ? `${Math.min(a, b)}:${Math.max(a, b)}:${plane}` : "";
    const known = index ? cuts.get(key) : undefined;
    if (known !== undefined) return known;
    const t = (level - z(low)) / (z(high) - z(low)),
      id = position.count + zs.length;
    names.forEach((_, which) => {
      for (let c = 0; c < sizes[which]!; c++) {
        const from = value(which, low, c);
        made[which]!.push(from + (value(which, high, c) - from) * t);
      }
    });
    zs.push(level);
    if (index) cuts.set(key, id);
    return id;
  };
  const out: number[] = [],
    groups = geometry.groups.map((group) => ({ ...group })),
    counts: number[] = [];
  for (let n = 0; n + 2 < corners; n += 3) {
    const before = out.length;
    let polygon = [at(n), at(n + 1), at(n + 2)];
    const low = Math.min(...polygon.map(z)),
      high = Math.max(...polygon.map(z));
    if (high - low > span + slack)
      for (let plane = Math.floor((low + slack) / span) + 1; plane * span < high - slack; plane++) {
        const level = plane * span,
          under: number[] = [],
          over: number[] = [];
        polygon.forEach((a, k) => {
          const b = polygon[(k + 1) % polygon.length]!,
            za = z(a),
            zb = z(b);
          if (za <= level) under.push(a);
          if (za >= level) over.push(a);
          if ((za < level && zb > level) || (za > level && zb < level)) {
            const c = cut(a, b, plane, level);
            under.push(c);
            over.push(c);
          }
        });
        for (let k = 1; k + 1 < under.length; k++) out.push(under[0]!, under[k]!, under[k + 1]!);
        polygon = over;
      }
    for (let k = 1; k + 1 < polygon.length; k++) out.push(polygon[0]!, polygon[k]!, polygon[k + 1]!);
    counts.push(out.length - before);
  }
  // Draw groups (one per material) follow their triangles.
  if (groups.length) {
    const starts = [0];
    for (const count of counts) starts.push(starts[starts.length - 1]! + count);
    geometry.clearGroups();
    for (const group of groups) {
      const first = group.start / 3,
        last = (group.start + group.count) / 3;
      geometry.addGroup(starts[first]!, starts[last]! - starts[first]!, group.materialIndex);
    }
  }
  const total = position.count + zs.length;
  names.forEach((name, which) => {
    const size = sizes[which]!,
      array = new Float32Array(total * size);
    for (let i = 0; i < position.count; i++)
      for (let c = 0; c < size; c++) array[i * size + c] = sources[which]!.getComponent(i, c);
    array.set(made[which]!, position.count * size);
    geometry.setAttribute(name, new THREE.BufferAttribute(array, size));
  });
  geometry.setIndex(
    total > 65535
      ? new THREE.BufferAttribute(Uint32Array.from(out), 1)
      : new THREE.BufferAttribute(Uint16Array.from(out), 1),
  );
  return (out.length - corners) / 3;
}

/** The longest run of any triangle north to south, in world metres: what a bend's accuracy depends on. */
export function longestAlongZ(geometry: THREE.BufferGeometry, world: THREE.Matrix4): number {
  const position = geometry.getAttribute("position");
  if (!position) return 0;
  const e = world.elements,
    zOf = (i: number): number =>
      e[2]! * position.getX(i) + e[6]! * position.getY(i) + e[10]! * position.getZ(i) + e[14]!;
  const index = geometry.getIndex(),
    corners = index ? index.count : position.count,
    at = (n: number): number => (index ? index.getX(n) : n);
  let longest = 0;
  for (let n = 0; n + 2 < corners; n += 3) {
    const a = zOf(at(n)),
      b = zOf(at(n + 1)),
      c = zOf(at(n + 2));
    longest = Math.max(longest, Math.max(a, b, c) - Math.min(a, b, c));
  }
  return longest;
}
