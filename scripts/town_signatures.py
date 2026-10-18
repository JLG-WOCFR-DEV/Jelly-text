"""Procedural shop/tower details. Footprints remain those of the shared town layout."""
import math
import bpy
from mathutils import Vector, Matrix
from candy_kit import cylinder, soft_box, sphere, tube, arch, finish, point


def croissant(pal, center, size=1, upright=False):
    x, y, z = center
    tube("Croissant", [(x + .008 * size * math.cos(a), y + (.006 if upright else .003) * size * math.sin(a), z + (.002 if upright else .006) * size * math.sin(a)) for a in (math.pi * (.12 + i * 1.76 / 16) - (math.pi / 2 if upright else 0) for i in range(17))], .003 * size, pal.pastry)
    for dx in (-.004, 0, .004):
        tube("Pastry score", [(x + dx * size, y + .003 * size, z + .003 * size), (x + dx * size, y + .005 * size, z + .006 * size)], .0006 * size, pal.cream)


def cake(pal, x, y, z, radius, height):
    cylinder("Cake sponge", x, y, z, radius, height * .58, pal.pastry, vertices=24)
    cylinder("Cake icing", x, y + height * .5, z, radius * 1.03, height * .16, pal.fondant, vertices=24)
    cylinder("Cake upper tier", x, y + height * .63, z, radius * .72, height * .3, pal.cream_light, vertices=24)
    sphere("Glazed cherry", (x, y + height * 1.05, z), (radius * .33,) * 3, pal.cane_red)
    tube("Cherry stem", [(x, y + height * 1.08, z), (x + .002, y + height * 1.25, z - .001)], .0007, pal.licorice)


def basket(pal, x, y, z, radius=.012):
    cylinder("Candy basket", x, y, z, radius, .009, pal.caramel, vertices=16)
    tube("Basket handle", [(x + radius * math.cos(a), y + .009 + radius * math.sin(a), z) for a in (i * math.pi / 12 for i in range(13))], .0014, pal.caramel)
    for i in range(5):
        a = i * math.pi * 2 / 5
        sphere("Basket sweets", (x + radius * .55 * math.cos(a), y + .01, z + radius * .55 * math.sin(a)), (.0038,) * 3, pal.gum_red if i % 2 else pal.gum_pink)


def shop_details(pal, b, top, rise):
    kind, x, z = b["kind"], b["x"], b["z"]
    front, ridge = z + b["d"] / 2, top + b["h"] + rise
    if kind not in ("bakery", "patisserie", "tea"):
        return
    # Convex, dark sugar glazing backs a visible, shallow display of pastries.
    display = x + b["w"] * .18
    sphere("Curved shop glazing", (display, top + .029, front + .003), (b["w"] * .27, .023, .011), pal.glass, segments=24, rings=12)
    soft_box("Display sill", (display, top + .012, front + .007), (b["w"] * .55, .004, .024), pal.cream_light, .001)
    if kind in ("bakery", "patisserie"):
        # Stripes stay at least 6 cm above the bank, including their lowest edge.
        n = 8; width = b["w"] * .85 / n
        for k in range(n):
            soft_box("Striped awning", (x + (k - 3.5) * width, top + .0615, front + .019), (width, .002, .034), pal.cane_red if k % 2 else pal.cane_white, .0005)
            sphere("Awning valance", (x + (k - 3.5) * width, top + .061, front + .034), (width * .5, .001, .002), pal.cane_red if k % 2 else pal.cane_white)
    if kind == "bakery":
        croissant(pal, (display - .017, top + .021, front + .012), .7)
        for dx in (-.002, .007):
            sphere("Baguette", (display + dx, top + .028, front + .013), (.003, .012, .003), pal.pastry)
            for k in range(3):
                tube("Baguette score", [(display + dx - .002, top + .023 + k * .004, front + .015), (display + dx + .002, top + .025 + k * .004, front + .015)], .0005, pal.cream)
        sphere("Round bread", (display + .019, top + .022, front + .014), (.008, .006, .004), pal.pastry)
        before = set(bpy.context.scene.objects)
        sign_x = x - b["w"] * .32
        tube("Sign bracket", [(sign_x, top + .1, front + .002), (sign_x, top + .1, front + .019)], .0015, pal.licorice)
        croissant(pal, (sign_x, top + .1, front + .019), 1.6, upright=True)
        for obj in set(bpy.context.scene.objects) - before:
            obj["high_sign"] = True
    if kind == "patisserie":
        for i in (-1, 0, 1):
            cake(pal, display + i * .017, top + .014, front + .011, .0068, .019 + .002 * i)
        # Old cake: 36 mm from its seat to the cherry top. New total: 72 mm.
        cake(pal, x, ridge, z, .021, .062)
    if kind == "tea":
        # Cup and saucer are exactly 1.4 times the original dimensions.
        # The saucer sits on the ridge instead of being cut by the roof.
        ridge += .0098
        cylinder("Saucer", x, ridge - .0098, z, .042, .0056, pal.cream_light, vertices=32)
        cylinder("Teacup", x, ridge - .0056, z, .028, .0308, pal.cream_light, vertices=32)
        cylinder("Tea surface", x, ridge + .0253, z, .023, .001, pal.caramel, vertices=32)
        tube("Cup rim", [(x + .026 * math.cos(a), ridge + .0255, z + .026 * math.sin(a)) for a in (i * math.pi * 2 / 32 for i in range(33))], .0024, pal.cream_light)
        tube("Cup handle", [(x + .0322 + .0126 * math.cos(a), ridge + .0112 + .0126 * math.sin(a), z) for a in (i * math.pi * 2 / 24 for i in range(25))], .0035, pal.cream_light)
        for i in range(3):
            tube("Sugar steam", [(x + (i - 1) * .014 + .005 * math.sin(a), ridge + .031 + a * .005, z + .002 * math.cos(a)) for a in (j * math.pi * 2 / 18 for j in range(19))], .0012, pal.cream_light)
        sphere("Teapot", (display, top + .028, front + .014), (.01, .009, .004), pal.cream_light)
        sphere("Teapot lid", (display, top + .037, front + .014), (.007, .002, .004), pal.fondant)
        tube("Teapot spout", [(display + .008, top + .026, front + .014), (display + .016, top + .036, front + .014)], .002, pal.cream_light)
        tube("Teapot handle", [(display - .011 + .005 * math.cos(a), top + .029 + .006 * math.sin(a), front + .014) for a in (i * math.pi * 2 / 16 for i in range(17))], .0014, pal.cream_light)


def tower_details(pal, b, top):
    x, z, crown = b["x"], b["z"], top + b["h"]
    soft_box("Lower cornice", (x, crown - .014, z), (b["w"] + .016, .008, b["d"] + .016), pal.cream_light, .002)
    face, y = z + b["d"] / 2 + .005, top + b["h"] * .74
    for i in range(12):
        a = i * math.pi / 6
        mark = soft_box("Clock index", (x + .023 * math.sin(a), y + .023 * math.cos(a), face + .002), (.002, .005, .002), pal.caramel, .0003)
        mark.rotation_euler[1] = -a
    for length, a in ((.018, 0), (.012, 1.9)):
        hand = soft_box("Licorice hand", (x + math.sin(a) * length / 2, y + math.cos(a) * length / 2, face + .004), (.0025, length, .002), pal.licorice, .0004)
        hand.rotation_euler[1] = -a
    for level in (.38, .56):
        arch("Arched tower window", x, top + b["h"] * level - .011, face, .019, .027, .004, pal.cream_light)
        arch("Tower pane", x, top + b["h"] * level - .009, face + .003, .013, .021, .003, pal.glass)
    r = b["w"] * .5
    for k in range(8):
        a = k * math.pi / 4
        tube("Dome rib", [(x + (r + .0007) * math.cos(t) * math.cos(a), crown + .005 + (r + .0007) * math.sin(t), z + (r + .0007) * math.cos(t) * math.sin(a)) for t in (j * math.pi / 2 / 16 for j in range(17))], .0013, pal.cream_light)
    tube("Tower cherry stem", [(x, crown + .005 + r + .015, z), (x + .006, crown + .005 + r + .028, z - .002)], .0015, pal.licorice)


def hall_details(pal, b, top):
    x, z = b["x"], b["z"]
    for side in (-1, 1):
        for axis in (0, 1):
            length = b["w"] if axis == 0 else b["d"]
            count = math.ceil(length / .02)
            for k in range(count):
                p = -length / 2 + (k + .5) * length / count
                sphere("Hall scallop", (x + (p if axis == 0 else side * (b["w"] / 2 + .007)), top + b["h"] + .002, z + (side * (b["d"] / 2 + .007) if axis == 0 else p)), (.01 if axis == 0 else .004, .01, .004 if axis == 0 else .01), pal.fondant)
    # The existing counter is 24 mm high, so baskets sit on it.
    for dx in (-.027, 0, .027):
        basket(pal, x + dx, top + .024, z, .011)


def check_footprint(objects, b, top):
    """Check authored vertices in world space, before material merging loses ownership."""
    checks = []
    for obj in objects:
        if obj.type != "MESH":
            continue
        matrix = Matrix.LocRotScale(obj.location, obj.rotation_euler.to_quaternion(), obj.scale)
        coords = [matrix @ v.co for v in obj.data.vertices]
        x0, x1 = min(p.x for p in coords), max(p.x for p in coords)
        z0, z1 = min(-p.y for p in coords), max(-p.y for p in coords)
        low = min(p.z for p in coords) - top
        excess = max(b["x"] - b["w"] / 2 - x0, x1 - b["x"] - b["w"] / 2, b["z"] - b["d"] / 2 - z0, z1 - b["z"] - b["d"] / 2, 0)
        sign = obj.get("high_sign", False) or obj.name.startswith(("Striped awning", "Awning valance"))
        assert excess <= .020001 or (sign and low >= .059999), f'{b["id"]}/{obj.name}: overhang {excess:.4f} m, clearance {low:.4f} m'
        checks.append({"building": b["id"], "part": obj.name, "overhangMm": round(excess * 1000, 3), "clearanceMm": round(low * 1000, 3), "highSign": bool(sign)})
    return checks
