import stoneColor from "../assets/floors/travertine-color.webp?url";
import stoneNormal from "../assets/floors/travertine-normal.webp?url";
import stoneRoughness from "../assets/floors/travertine-roughness.webp?url";
import stoneAo from "../assets/floors/travertine-ao.webp?url";
import woodColor from "../assets/floors/parquet-color.webp?url";
import woodNormal from "../assets/floors/parquet-normal.webp?url";
import woodRoughness from "../assets/floors/parquet-roughness.webp?url";
import woodAo from "../assets/floors/parquet-ao.webp?url";
import type { FloorTextureUrls } from "./floor-textures.ts";

export const FLOOR_TEXTURE_URLS: FloorTextureUrls = {
  travertine: { color: stoneColor, normal: stoneNormal, roughness: stoneRoughness, ao: stoneAo },
  parquet: { color: woodColor, normal: woodNormal, roughness: woodRoughness, ao: woodAo },
};
