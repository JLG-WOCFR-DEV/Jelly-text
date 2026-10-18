"""Author the candy mini-town (blockout with signature details) and export its texture-free GLB.

Run through Portly: Blender --background --factory-startup --python scripts/build-town.py [-- --previews]
Dimensions come from assets/town/layout.json (written from src/physics/town-layout.ts with
scripts/export-town-layout.mjs), so roofs, banks and bridges match the physics exactly.
The ghost statue on the fountain is not here: the app builds it from the mascot's own shape.
"""
from pathlib import Path
import json, math, sys
from datetime import datetime, timezone
import bpy, bmesh

sys.path.insert(0, str(Path(__file__).resolve().parent))
from candy_kit import (Palette, apply, clear_scene, cotton_tree, cylinder, finish, gumdrop, join_by_material,
                       licorice_bridge, point, render_previews, soft_box, striped_post, house, facade_variant)
from town_signatures import shop_details, tower_details, hall_details, check_footprint, basket
from town_props import fence, lamp, sweet

ROOT = Path(__file__).resolve().parents[1]
L = json.loads((ROOT / "assets" / "town" / "layout.json").read_text())
PREVIEWS = "--previews" in sys.argv
OUT = ROOT / sys.argv[sys.argv.index("--out") + 1] if "--out" in sys.argv else Path("/tmp/jelly-recettes") / datetime.now(timezone.utc).strftime("%Y-%m-%dT%H-%M-%S-%f") / "build-town"
clear_scene()
pal = Palette()
base, top = L["base"], L["base"]["top"]

# --- Ground: cream banks (outer corners rounded) and rose river beds --------------------------
for rect in L["banks"]:
    corners = [(sx, sz) for sx, x in ((-1, rect["x0"]), (1, rect["x1"])) for sz, z in ((-1, rect["z0"]), (1, rect["z1"]))
               if abs(abs(x) - base["hx"]) < 1e-6 and abs(abs(z) - base["hz"]) < 1e-6]
    soft_box("Bank", ((rect["x0"] + rect["x1"]) / 2, top / 2, (rect["z0"] + rect["z1"]) / 2),
             (rect["x1"] - rect["x0"], top, rect["z1"] - rect["z0"]), pal.cream, .006, plan_corner=base["corner"], corners=corners)
for seg in L["river"]["segments"]:
    soft_box("River bed", ((seg["x0"] + seg["x1"]) / 2, .0015, (seg["z0"] + seg["z1"]) / 2), (seg["x1"] - seg["x0"] + .004, .003, seg["z1"] - seg["z0"] + .004), pal.bed, 0)

# --- Bridges -------------------------------------------------------------------------------
bridge = L["bridge"]
def deck_top(dx):
    u = min(1, abs(dx) / bridge["hx"])
    return bridge["endTop"] + (bridge["crownTop"] - bridge["endTop"]) * (1 - u * u)
for b in L["bridges"]:
    licorice_bridge(pal, b["x"], b["z"], bridge, deck_top, bridge["hx"] + bridge["postInset"], bridge["hz"] + .006, top)

# --- Buildings -------------------------------------------------------------------------------
rise, overhang, slab = L["roofRise"], .008, .007

def prism(name, x, z, w, d, eaves, height, mat):
    """Gable wall: a triangular prism under the roof, ridge along z."""
    mesh = bmesh.new()
    tri = [(-w / 2, eaves), (w / 2, eaves), (0, eaves + height)]
    front = [mesh.verts.new(point(x + px, py, z + d / 2)) for px, py in tri]
    back = [mesh.verts.new(point(x + px, py, z - d / 2)) for px, py in tri]
    mesh.faces.new(front); mesh.faces.new(list(reversed(back)))
    for i in range(3):
        j = (i + 1) % 3
        mesh.faces.new((front[i], back[i], back[j], front[j]))
    data = bpy.data.meshes.new(name); mesh.to_mesh(data); mesh.free()
    obj = bpy.data.objects.new(name, data); bpy.context.collection.objects.link(obj)
    return finish(obj, name, mat, smooth=False)

def gable_roof(b, mat):
    """Two slabs whose top faces follow the physics ramps from the eaves to the ridge."""
    eaves, half = top + b["h"], b["w"] / 2
    angle = math.atan(rise / half)
    length = (half + overhang) / math.cos(angle)
    for side in (-1, 1):
        mid = side * (half + overhang) / 2 - side * overhang  # centre of the slab span, measured from the ridge
        x_mid = side * (half + overhang) / 2
        y_top = eaves + rise - abs(x_mid) * math.tan(angle)
        nx, ny = side * math.sin(angle), math.cos(angle)
        slab_obj = soft_box("Roof", (b["x"] + x_mid - nx * slab / 2, y_top - ny * slab / 2, b["z"]), (length, slab, b["d"] + overhang * 2), mat, .003)
        slab_obj.rotation_euler = (0, side * angle, 0)
    prism("Gable", b["x"], b["z"], b["w"] - .002, b["d"] - .002, eaves, rise * .98, pal.cream)

def facade(b, door=True, windows=2):
    """Door and windows on the front (+z) face."""
    front = b["z"] + b["d"] / 2
    if door:
        soft_box("Door", (b["x"], top + .024, front + .002), (.026, .046, .006), pal.chocolate, .008)
    for k in range(windows):
        wx = b["x"] + (k - (windows - 1) / 2) * b["w"] * .55
        if door and abs(wx - b["x"]) < .03:
            continue
        soft_box("Window frame", (wx, top + b["h"] * .62, front + .0015), (.024, .024, .004), pal.cream_light, .002)
        soft_box("Window", (wx, top + b["h"] * .62, front + .003), (.016, .016, .004), pal.glass, .002)

def awning(b):
    """Red and white striped awning over the shop window."""
    front, n = b["z"] + b["d"] / 2, 6
    width = b["w"] * .8 / n
    for k in range(n):
        x = b["x"] - b["w"] * .4 + width * (k + .5)
        stripe = soft_box("Awning", (x, top + b["h"] * .55, front + .016), (width, .004, .03), pal.cane_red if k % 2 == 0 else pal.cane_white, .0015)
        stripe.rotation_euler = (math.radians(-28), 0, 0)
    soft_box("Shop window", (b["x"], top + .03, front + .002), (b["w"] * .6, .034, .005), pal.glass, .003)

footprint_checks = []
for b in L["buildings"]:
    before = set(bpy.context.scene.objects)
    print("Authoring", b["id"], flush=True)
    kind, roof_mat = b["kind"], pal.chocolate if b["roof"] == "chocolate" else pal.fondant
    if kind == "hall":
        for sx in (-1, 1):
            for sz in (-1, 1):
                striped_post(pal, "Column", b["x"] + sx * (b["w"] / 2 - .01), b["z"] + sz * (b["d"] / 2 - .01), top, .008, b["h"], 0, pitch=.05)
        soft_box("Hall roof", (b["x"], top + b["h"] + .008, b["z"]), (b["w"] + .02, .016, b["d"] + .02), roof_mat, .006)
        soft_box("Hall counter", (b["x"], top + .012, b["z"]), (b["w"] * .6, .024, .02), pal.licorice, .004)
        hall_details(pal, b, top)
        footprint_checks.extend(check_footprint(set(bpy.context.scene.objects) - before, b, top))
        continue
    if kind != "tower":
        house(pal, {**b, "ground": top, "roofRise": rise})
    else:
        soft_box("Walls", (b["x"], top + b["h"] / 2, b["z"]), (b["w"], b["h"], b["d"]), pal.cream, .004)
        soft_box("Plinth", (b["x"], top + .004, b["z"]), (b["w"] + .006, .008, b["d"] + .006), pal.cream_light, .002)
    if kind == "tower":
        crown = top + b["h"]
        soft_box("Cornice", (b["x"], crown - .004, b["z"]), (b["w"] + .01, .01, b["d"] + .01), pal.cream_light, .003)
        bpy.ops.mesh.primitive_uv_sphere_add(segments=40, ring_count=20, radius=b["w"] * .5, location=point(b["x"], crown + .005, b["z"]))
        dome = bpy.context.object
        mesh = bmesh.new(); mesh.from_mesh(dome.data)
        bmesh.ops.bisect_plane(mesh, geom=mesh.verts[:] + mesh.edges[:] + mesh.faces[:], plane_co=dome.location * 0, plane_no=(0, 0, 1), clear_inner=True)
        mesh.to_mesh(dome.data); mesh.free()
        finish(dome, "Dome", pal.fondant)
        bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=12, radius=.012, location=point(b["x"], crown + .005 + b["w"] * .5 + .008, b["z"]))
        finish(bpy.context.object, "Cherry", pal.cane_red)
        face_z = b["z"] + b["d"] / 2 + .002
        bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=.028, depth=.004, location=point(b["x"], top + b["h"] * .74, face_z))
        clock = bpy.context.object; clock.rotation_euler = (math.radians(90), 0, 0); finish(clock, "Clock face", pal.cream_light)
        facade(b, door=True, windows=0)
        tower_details(pal, b, top)
        footprint_checks.extend(check_footprint(set(bpy.context.scene.objects) - before, b, top))
        continue
    shop_details(pal, b, top, rise)
    footprint_checks.extend(check_footprint(set(bpy.context.scene.objects) - before, b, top))

OUT.mkdir(parents=True, exist_ok=True)
(OUT / "footprints.json").write_text(json.dumps({"parts": len(footprint_checks), "checks": footprint_checks}, indent=2) + "\n")

# --- Fountain: rim, pool floor and pedestal (the glowing ghost statue is built by the app) --
f = L["fountain"]
mesh = bmesh.new(); segments = 72
outer = [mesh.verts.new(point(f["x"] + math.cos(a) * f["radius"], top, f["z"] + math.sin(a) * f["radius"])) for a in (i / segments * 2 * math.pi for i in range(segments))]
inner = [mesh.verts.new(point(f["x"] + math.cos(a) * (f["radius"] - f["rimThickness"]), top, f["z"] + math.sin(a) * (f["radius"] - f["rimThickness"]))) for a in (i / segments * 2 * math.pi for i in range(segments))]
for i in range(segments):
    j = (i + 1) % segments
    mesh.faces.new((outer[i], outer[j], inner[j], inner[i]))
ring = bmesh.ops.extrude_face_region(mesh, geom=mesh.faces[:])
bmesh.ops.translate(mesh, vec=(0, 0, f["rim"]), verts=[v for v in ring["geom"] if isinstance(v, bmesh.types.BMVert)])
bmesh.ops.recalc_face_normals(mesh, faces=mesh.faces[:])
data = bpy.data.meshes.new("Fountain rim"); mesh.to_mesh(data); mesh.free()
rim = bpy.data.objects.new("Fountain rim", data); bpy.context.collection.objects.link(rim)
apply(rim, "BEVEL", width=.003, segments=3, limit_method="ANGLE")
finish(rim, "Fountain rim", pal.cream_light)
cylinder("Fountain floor", f["x"], top, f["z"], f["radius"] - f["rimThickness"], .002, pal.bed, vertices=64)
cylinder("Pedestal", f["x"], top, f["z"], f["pedestal"]["radius"], f["pedestal"]["height"], pal.cream_light, vertices=48)
cylinder("Pedestal top", f["x"], top + f["pedestal"]["height"] - .004, f["z"], f["pedestal"]["radius"] + .004, .006, pal.fondant, vertices=48)

# --- Small things -----------------------------------------------------------------------------
tree = L["tree"]
for i, (x, z) in enumerate(L["trees"]):
    cotton_tree(pal, x, z, top, tree["trunkBottom"], tree["trunkTop"], tree["trunkHeight"], tree["canopy"], detail=3, puffs=3 if i % 3 == 0 else 5)
print("Trees authored", flush=True)
for i, (x, z, flavor) in enumerate(L["gumdrops"]):
    sweet(pal, x, z, top, L["gumdrop"]["radius"], L["gumdrop"]["height"], flavor, i % 3)
print("Sweets authored", flush=True)
bench = L["bench"]
for x, z, turned in L["benches"]:
    w, d = (bench["d"], bench["w"]) if turned else (bench["w"], bench["d"])
    soft_box("Bench seat", (x, top + bench["seat"] - .003, z), (w, .006, d), pal.licorice, .002)
    for k in (-1, 1):
        lx, lz = (x, z + k * bench["w"] * .38) if turned else (x + k * bench["w"] * .38, z)
        soft_box("Bench leg", (lx, top + (bench["seat"] - .006) / 2, lz), (.008 if not turned else bench["d"], bench["seat"] - .006, bench["d"] if not turned else .008), pal.cream_light, .0015)
for x, z in L["posts"]:
    striped_post(pal, "Street post", x, z, top, .008, .05, .009, pitch=.03)
for f in L["fences"]:
    fence(pal, f, top)
for l in L["lamps"]:
    lamp(pal, l, top)
for b in L["baskets"]:
    basket(pal, b["x"], top + b["bottom"], b["z"], .011)

print("Joining by material", flush=True)
join_by_material("Town")
polygons = sum(len(obj.data.polygons) for obj in bpy.context.scene.objects if obj.type == "MESH")
assert polygons <= 120_000, f"Town polygon budget exceeded: {polygons}"
assert len(bpy.context.scene.objects) <= 16, "Town mesh budget exceeded"
bpy.context.scene["description"] = "Jelly Text: candy mini-town. Cream banks, S-shaped rose river, licorice bridges, houses with chocolate or fondant roofs, clock tower, fountain square."
asset_dir = ROOT / "assets" / "town"; runtime_dir = ROOT / "src" / "assets"
bpy.ops.wm.save_as_mainfile(filepath=str(asset_dir / "town.blend"), compress=True)
bpy.ops.export_scene.gltf(filepath=str(runtime_dir / "town.glb"), export_format="GLB", export_yup=True,
                          export_extras=True, export_cameras=False, export_lights=False, export_animations=False,
                          export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=6,
                          export_draco_position_quantization=14, export_draco_normal_quantization=10)
polygons = sum(len(obj.data.polygons) for obj in bpy.context.scene.objects if obj.type == "MESH")
print(f"Town exported: {len(bpy.context.scene.objects)} material meshes, {polygons} source polygons")

if PREVIEWS:
    level = L["river"]["level"]
    planes = [((s["x0"] + s["x1"]) / 2, level, (s["z0"] + s["z1"]) / 2, s["x1"] - s["x0"], s["z1"] - s["z0"]) for s in L["river"]["segments"]]
    out = OUT
    views = {
        "trois-quarts": ((1.4, 1.25, 1.65), (0, .03, 0)), "dessus": ((0, 2.3, .001), (0, 0, 0)),
        "place": ((.25, .32, .3), (-.2, .07, -.24)),
    }
    for variant in range(3):
        ids = ["house-8", "house-6", "house-1"]
        b = next(b for b in L["buildings"] if b["id"] == ids[variant])
        views[f"maison-{variant}"] = ((b["x"] + .17, top + .28, b["z"] + .38), (b["x"], top + .075, b["z"]))
    for b in L["buildings"]:
        if b["kind"] in ("bakery", "patisserie", "tea", "hall", "tower"):
            height, distance, offset = .085, .50, .19
            if b["kind"] == "tower":
                height, distance, offset = .17, .78, .22
            elif b["kind"] == "bakery":
                height, distance, offset = .075, .52, .28
            elif b["kind"] == "patisserie":
                height, distance, offset = .10, .52, -.26
            elif b["kind"] == "tea":
                height, distance, offset = .10, .54, .19
            views[b["id"]] = ((b["x"] + offset, top + height + .13, b["z"] + distance), (b["x"], top + height, b["z"]))
    if "--view" in sys.argv:
        views = {name: views[name] for name in sys.argv[sys.argv.index("--view") + 1].split(",")}
    render_previews(out, views, water_planes=planes, cpu="--cpu-previews" in sys.argv)
    print("Previews rendered")
