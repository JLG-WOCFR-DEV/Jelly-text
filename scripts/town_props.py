"""Small procedural town props; all placements are supplied by the shared layout."""
import math
from candy_kit import soft_box, cylinder, sphere, tube, gumdrop


def fence_segments(f):
    x0, x1, z0, z1 = (f[k] for k in ("x0", "x1", "z0", "z1"))
    left, right = f["gateX"] - f["gap"] / 2, f["gateX"] + f["gap"] / 2
    return [(x0, z0, x1, z0), (x0, z0, x0, z1), (x1, z0, x1, z1), (x0, z1, left, z1), (right, z1, x1, z1)]


def fence(pal, f, ground):
    picks = set(); h, t = f["height"], f["thickness"]
    for x0, z0, x1, z1 in fence_segments(f):
        length = math.hypot(x1 - x0, z1 - z0)
        count = max(1, math.ceil(length / .016))
        for i in range(count + 1):
            picks.add((round(x0 + (x1 - x0) * i / count, 6), round(z0 + (z1 - z0) * i / count, 6)))
        for y in (.40, .78):
            soft_box("Sugar fence rail", ((x0 + x1) / 2, ground + h * y, (z0 + z1) / 2), (max(t * .75, abs(x1 - x0)), .003, max(t * .75, abs(z1 - z0))), pal.cream_light, .0006)
    for x, z in sorted(picks):
        soft_box("Sugar fence picket", (x, ground + h / 2, z), (t, h, t), pal.cream_light, 0)
        sphere("Fence sugar cap", (x, ground + h, z), (t / 2,) * 3, pal.cream_light, segments=8, rings=4)


def lamp(pal, b, ground):
    x, z, h, r = (b[k] for k in ("x", "z", "height", "globe"))
    cylinder("Lamp foot", x, ground, z, b["footRadius"], b["footHeight"], pal.licorice, vertices=16)
    cylinder("Licorice lamp", x, ground + b["footHeight"], z, b["radius"], h - b["footHeight"], pal.licorice, vertices=16)
    sphere("Cream sugar globe", (x, ground + h + r, z), (r,) * 3, pal.cream_light, segments=20, rings=10)
    cylinder("Lamp crown", x, ground + h + 2 * r - .0015, z, .004, .003, pal.licorice, vertices=16)


def sweet(pal, x, z, ground, radius, height, flavor, variant):
    mat = pal.gum_red if flavor == "red" else pal.gum_pink
    if variant == 0:
        gumdrop(pal, x, z, ground, radius, height, flavor)
    elif variant == 1:
        soft_box("Berlingot", (x, ground + height / 2, z), (radius * 1.6, height, radius * 1.6), mat, .004, rotation_y=math.pi / 4)
        soft_box("Berlingot sugar stripe", (x, ground + height + .0003, z), (.0025, .0008, radius * 1.5), pal.cream_light, .0003, rotation_y=math.pi / 4)
    else:
        cylinder("Marshmallow", x, ground, z, radius * .92, height, mat, vertices=24)
        tube("Marshmallow sugar spiral", [(x + radius * .92 * math.cos(a), ground + .0016 + (height - .0032) * i / 48, z + radius * .92 * math.sin(a)) for i, a in enumerate(j * math.pi * 3 / 48 for j in range(49))], .0016, pal.cream_light)
