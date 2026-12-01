import * as THREE from "three/webgpu";

export const FLOOR_MAPS = ["color", "normal", "roughness", "ao"] as const;
export const FLOOR_MATERIALS = ["travertine", "parquet"] as const;
export type FloorMap = (typeof FLOOR_MAPS)[number];
export type FloorMaterial = (typeof FLOOR_MATERIALS)[number];
export type FloorTextureUrls = Record<FloorMaterial, Record<FloorMap, string>>;
export type FloorTextureMaps = Record<FloorMaterial, Record<FloorMap, THREE.Texture>>;

/** A single owner for the shared, mipmapped PBR maps across all floor variants. */
export class FloorTextures {
  private disposed = false;
  readonly maps: FloorTextureMaps;
  private readonly pending = new Map<FloorMaterial, Promise<void>>();
  private readonly request?: (material: FloorMaterial) => Promise<FloorTextures>;
  constructor(maps: FloorTextureMaps, request?: (material: FloorMaterial) => Promise<FloorTextures>) {
    this.maps = maps;
    this.request = request;
  }

  ensure(material: FloorMaterial): Promise<void> {
    if (!this.request || this.disposed) return Promise.resolve();
    let pending = this.pending.get(material);
    if (!pending) {
      pending = this.request(material)
        .then((loaded) => {
          if (!this.disposed)
            for (const map of FLOOR_MAPS) {
              this.maps[material][map].copy(loaded.maps[material][map]);
              this.maps[material][map].needsUpdate = true;
            }
          loaded.dispose();
        })
        .catch((error) => {
          this.pending.delete(material);
          throw error;
        });
      this.pending.set(material, pending);
    }
    return pending;
  }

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
  load: (url: string) => Promise<THREE.Texture> = (url) => new THREE.TextureLoader().loadAsync(url),
  materials: readonly FloorMaterial[] = FLOOR_MATERIALS,
): Promise<FloorTextures> {
  const entries = materials.flatMap((material) =>
    FLOOR_MAPS.map((map) => ({ material, map, url: urls[material][map] })),
  );
  // Wait for every request even on failure so late successes cannot leak textures.
  const results = await Promise.allSettled(
    entries.map(async ({ material, map, url }) => {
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
    }),
  );
  const failure = results.find((result) => result.status === "rejected");
  if (failure?.status === "rejected") {
    for (const result of results) if (result.status === "fulfilled") result.value.dispose();
    throw new Error("Les textures du sol n’ont pas pu être chargées.", { cause: failure.reason });
  }
  const maps = { travertine: {}, parquet: {} } as FloorTextureMaps;
  for (const material of FLOOR_MATERIALS)
    if (!materials.includes(material)) for (const map of FLOOR_MAPS) maps[material][map] = new THREE.Texture();
  results.forEach((result, index) => {
    if (result.status !== "fulfilled") return;
    const entry = entries[index]!;
    maps[entry.material][entry.map] = result.value;
  });
  return new FloorTextures(maps);
}

/** The hidden table starts with local one-pixel images; only the displayed floor requests its maps. */
export function deferredFloorTextures(urls: FloorTextureUrls): FloorTextures {
  const maps = { travertine: {}, parquet: {} } as FloorTextureMaps;
  for (const material of FLOOR_MATERIALS)
    for (const map of FLOOR_MAPS) {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 1;
      const context = canvas.getContext("2d")!;
      context.fillStyle = map === "normal" ? "#8080ff" : map === "color" ? "#e8d9c4" : "#ffffff";
      context.fillRect(0, 0, 1, 1);
      const texture = new THREE.Texture(canvas);
      texture.needsUpdate = true;
      texture.colorSpace = map === "color" ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      maps[material][map] = texture;
    }
  return new FloorTextures(maps, (material) => loadFloorTextures(urls, undefined, [material]));
}
