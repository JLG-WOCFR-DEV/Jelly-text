#!/bin/sh
set -eu

# Source archives: ambientCG Travertine001 and WoodFloor051, 1K-JPG, CC0.
# Pass the two downloaded ZIPs; only the four maps used by the renderer ship.
stone_archive="${1:?Pass Travertine001_1K-JPG.zip}"
wood_archive="${2:?Pass WoodFloor051_1K-JPG.zip}"
staging="$(mktemp -d)"
trap 'rm -rf "$staging"' EXIT
mkdir -p src/assets/floors

prepare() {
  archive="$1"; source="$2"; target="$3"
  for map in Color NormalGL Roughness AmbientOcclusion; do
    unzip -p "$archive" "${source}_1K-JPG_${map}.jpg" > "$staging/$map.jpg"
    case "$map" in
      Color) name=color; cwebp -quiet -q 86 -m 6 "$staging/$map.jpg" -o "src/assets/floors/$target-$name.webp" ;;
      NormalGL) name=normal; cwebp -quiet -lossless -m 6 "$staging/$map.jpg" -o "src/assets/floors/$target-$name.webp" ;;
      Roughness) name=roughness; cwebp -quiet -q 92 -m 6 "$staging/$map.jpg" -o "src/assets/floors/$target-$name.webp" ;;
      AmbientOcclusion) name=ao; cwebp -quiet -q 92 -m 6 "$staging/$map.jpg" -o "src/assets/floors/$target-$name.webp" ;;
    esac
  done
}

prepare "$stone_archive" Travertine001 travertine
prepare "$wood_archive" WoodFloor051 parquet
