import * as THREE from "three/webgpu";

export const FLOOR_MAPS = ["color", "normal", "roughness", "ao"] as const;
export const FLOOR_MATERIALS = ["travertine", "parquet"] as const;
export type FloorMap = typeof FLOOR_MAPS[number];
export type FloorMaterial = typeof FLOOR_MATERIALS[number];
export type FloorTextureUrls = Record<FloorMaterial, Record<FloorMap, string>>;
export type FloorTextureMaps = Record<FloorMaterial, Record<FloorMap, THREE.Texture>>;

/** A single owner for the shared, mipmapped PBR maps across all floor variants. */
export class FloorTextures {
  private disposed = false;
  readonly maps: FloorTextureMaps;
  constructor(maps: FloorTextureMaps) { this.maps = maps; }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const material of FLOOR_MATERIALS) {
      for (const map of FLOOR_MAPS) this.maps[material][map].dispose();
    }
  }
}

export async function loadFloorTextures(
  urls: FloorTextureUrls,
  load: (url: string) => Promise<THREE.Texture> = url => new THREE.TextureLoader().loadAsync(url),
): Promise<FloorTextures> {
  const entries = FLOOR_MATERIALS.flatMap(material => FLOOR_MAPS.map(map => ({ material, map, url: urls[material][map] })));
  // Wait for every request even on failure so late successes cannot leak textures.
  const results = await Promise.allSettled(entries.map(async ({ material, map, url }) => {
    const value = await load(url);
    value.name = `floor-${material}-${map}`;
    value.colorSpace = map === "color" ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    value.wrapS = value.wrapT = THREE.RepeatWrapping;
    value.minFilter = THREE.LinearMipmapLinearFilter;
    value.magFilter = THREE.LinearFilter;
    value.generateMipmaps = true;
    value.anisotropy = 4;
    value.needsUpdate = true;
    return value;
  }));
  const failure = results.find(result => result.status === "rejected");
  if (failure?.status === "rejected") {
    for (const result of results) if (result.status === "fulfilled") result.value.dispose();
    throw new Error("Les textures du sol n’ont pas pu être chargées.", { cause: failure.reason });
  }
  const maps = { travertine: {}, parquet: {} } as FloorTextureMaps;
  results.forEach((result, index) => {
    if (result.status !== "fulfilled") return;
    const entry = entries[index]!;
    maps[entry.material][entry.map] = result.value;
  });
  return new FloorTextures(maps);
}
