"""Blender CPU recipe: ray-cast 9 points per physical roof slope in the authored model.

Blender --background assets/town/town.blend --python scripts/verify-town-roofs.py
"""
from pathlib import Path
import json
import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[1]
layout = json.loads((ROOT / "assets/town/layout.json").read_text())
deps = bpy.context.evaluated_depsgraph_get()
samples, worst = [], 0
for b in layout["buildings"]:
    if b["kind"] in ("tower", "hall"):
        continue
    for side in (-1, 1):
        for u in (.2, .5, .8):
            for v in (-.32, 0, .32):
                x, z = b["x"] + side * u * b["w"] / 2, b["z"] + v * b["d"]
                expected = layout["base"]["top"] + b["h"] + layout["roofRise"] * (1 - u)
                hit, loc, *_ = bpy.context.scene.ray_cast(deps, Vector((x, -z, expected + .0021)), Vector((0, 0, -1)), distance=.02)
                assert hit, f'{b["id"]}: missing roof at {x}, {z}'
                error = abs(loc.z - expected); worst = max(worst, error)
                assert error <= .002, f'{b["id"]}: {error * 1000:.3f} mm from physics at {x}, {z}'
                samples.append({"building": b["id"], "side": side, "u": u, "v": v, "errorMm": round(error * 1000, 5)})
report = {"samples": len(samples), "worstMm": worst * 1000, "grid": samples}
print("verify-town-roofs:", json.dumps(report))
