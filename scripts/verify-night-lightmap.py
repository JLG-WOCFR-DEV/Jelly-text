"""CPU pixels of the actual WebP, sampled on authored wall triangles (no image alteration)."""
import argparse, json
from pathlib import Path
from PIL import Image

root = Path(__file__).resolve().parents[1]
parser=argparse.ArgumentParser();parser.add_argument('--decor',choices=['town','candy'],default='town');decor=parser.parse_args().decor
samples = json.loads((root / f"src/assets/{decor}-night-samples.json").read_text())
image = Image.open(root / f"src/assets/{decor}-lightmap-night.webp").convert("RGB")
assert image.size == (samples["width"], samples["height"]) == (2048, 2048)

def average(points):
    assert len(points) >= 32
    values = []
    for point in points:
        u, v = point["uv"]
        x, y = round(u * (image.width - 1)), round((1 - v) * (image.height - 1))
        assert 0 <= x < image.width and 0 <= y < image.height
        rgb = image.getpixel((x, y))
        linear = [c / 255 / 12.92 if c / 255 <= .04045 else ((c / 255 + .055) / 1.055) ** 2.4 for c in rgb]
        values.append(sum(c * w for c, w in zip(linear, [.2126, .7152, .0722])))
    return sum(values) / len(values)

near, far = average(samples["near"]), average(samples["far"])
report = {"width": image.width, "height": image.height, "nearSamples": len(samples["near"]), "farSamples": len(samples["far"]), "nearLuminance": near, "farLuminance": far, "ratio": near / max(1e-9, far)}
print(json.dumps(report))
assert near > far, "Walls near the street lamps must be brighter than distant walls"
