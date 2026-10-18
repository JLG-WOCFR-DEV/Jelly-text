"""Author the candy-river diorama in Blender and export its texture-free GLB.

Run through Portly: Blender --background --factory-startup --python scripts/build-candy.py [-- --previews]
Dimensions come from assets/candy/layout.json (written from src/physics/candy-layout.ts), so the
physics and the model never drift apart. Coordinates are the application's Y-up metres.
"""
from pathlib import Path
import json, math, sys, tempfile
import bpy, bmesh
from mathutils import Vector, noise

ROOT = Path(__file__).resolve().parents[1]
L = json.loads((ROOT / "assets" / "candy" / "layout.json").read_text())
PREVIEWS = "--previews" in sys.argv
bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)

def point(x, y, z):
    return (x, -z, y)

def material(name, color, roughness=.6, sheen=0.0, coat=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF")
    rgb = tuple(int(color[i:i+2], 16) / 255 for i in (1, 3, 5))
    linear = tuple(c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4 for c in rgb)
    shader.inputs["Base Color"].default_value = (*linear, 1)
    shader.inputs["Roughness"].default_value = roughness
    if sheen:
        shader.inputs["Sheen Weight"].default_value = sheen
        shader.inputs["Sheen Tint"].default_value = (1, .92, .96, 1)
    if coat:
        shader.inputs["Coat Weight"].default_value = coat
        shader.inputs["Coat Roughness"].default_value = .18
    mat.diffuse_color = (*linear, 1)
    return mat

cream = material("Cream fondant", "#f4dcb2", .55)
bed = material("Rose syrup bed", "#e7788f", .5)
licorice = material("Licorice", "#2a1c19", .32, coat=.4)
cane_red = material("Barley sugar red", "#e3263a", .3, coat=.5)
cane_white = material("Barley sugar white", "#f7efe3", .32, coat=.5)
cotton = material("Cotton candy", "#f48fbb", 1.0, sheen=.6)
caramel = material("Caramel", "#c98b4c", .55)
gum_red = material("Gumdrop red", "#df2c3c", .78)
gum_pink = material("Gumdrop pink", "#ef5f9f", .78)

def finish(obj, name, mats, smooth=True):
    obj.name = name
    for mat in mats if isinstance(mats, (list, tuple)) else [mats]:
        obj.data.materials.append(mat)
    if smooth:
        for face in obj.data.polygons:
            face.use_smooth = True
    return obj

def apply(obj, kind, **settings):
    mod = obj.modifiers.new(kind.title(), kind)
    for key, value in settings.items():
        setattr(mod, key, value)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=mod.name)
    return obj

def soft_box(name, center, size, mat, radius=.004, plan_corner=0.0, corners=None):
    """Box in app space; `plan_corner` rounds the listed vertical edges in plan, like the base slab."""
    bpy.ops.mesh.primitive_cube_add(size=1, location=point(*center))
    obj = bpy.context.object
    obj.dimensions = (size[0], size[2], size[1])
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if plan_corner:
        mesh = bmesh.new(); mesh.from_mesh(obj.data)
        edges = [e for e in mesh.edges if abs((e.verts[0].co - e.verts[1].co).normalized().z) > .99
                 and (corners is None or any(all((v.co.x > 0) == (sx > 0) and (-v.co.y > 0) == (sz > 0) for v in e.verts) for sx, sz in corners))]
        bmesh.ops.bevel(mesh, geom=edges, offset=plan_corner, segments=10, affect="EDGES", profile=.5)
        mesh.to_mesh(obj.data); mesh.free()
    if radius:
        apply(obj, "BEVEL", width=radius, segments=4, limit_method="ANGLE")
        apply(obj, "WEIGHTED_NORMAL", keep_sharp=True)
    return finish(obj, name, mat)

def displace(obj, size, strength, seed_offset=0.0):
    """Bake a procedural relief into the geometry so it survives the GLB export."""
    tex = bpy.data.textures.new(f"{obj.name} relief", "CLOUDS")
    tex.noise_scale = size; tex.noise_depth = 2; tex.noise_basis = "BLENDER_ORIGINAL"
    mod = obj.modifiers.new("Relief", "DISPLACE")
    mod.texture = tex; mod.strength = strength; mod.mid_level = .5; mod.texture_coords = "GLOBAL"
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=mod.name)

# --- Base: two cream banks either side of the canal, rounded outer corners -------------------
base, river = L["base"], L["river"]
bank_w = base["hx"] - river["hx"]
for side in (-1, 1):
    cx = side * (river["hx"] + bank_w / 2)
    soft_box("Bank", (cx, base["top"] / 2, 0), (bank_w, base["top"], base["hz"] * 2), cream, .008,
             plan_corner=base["corner"], corners=[(side, -1), (side, 1)])
soft_box("Canal bed", (0, .0015, 0), (river["hx"] * 2 + .004, .003, base["hz"] * 2), bed, 0)

# --- Licorice bridge: 8 identical planks on an arch, 2 rails, 4 barley-sugar posts -------------
bridge = L["bridge"]
def deck_top(x):
    u = min(1, abs(x) / bridge["hx"])
    return bridge["endTop"] + (bridge["crownTop"] - bridge["endTop"]) * (1 - u * u)
plank_w = (bridge["hx"] * 2 - bridge["gap"] * (bridge["planks"] - 1)) / bridge["planks"]
for i in range(bridge["planks"]):
    x = -bridge["hx"] + plank_w / 2 + i * (plank_w + bridge["gap"])
    slope = (deck_top(x + .001) - deck_top(x - .001)) / .002
    plank = soft_box("Plank", (x, deck_top(x) - bridge["thickness"] / 2, 0), (plank_w, bridge["thickness"], bridge["hz"] * 2), licorice, .0028)
    plank.rotation_euler = (0, -math.atan(slope), 0)  # app Z axis is Blender -Y
for z in (-1, 1):
    curve = bpy.data.curves.new("Rail", "CURVE"); curve.dimensions = "3D"
    spline = curve.splines.new("POLY"); count = 24
    post_x = abs(L["posts"][0][0])
    spline.points.add(count - 1)
    for k in range(count):
        x = -post_x + 2 * post_x * k / (count - 1)
        spline.points[k].co = (*point(x, deck_top(min(abs(x), bridge["hx"])) + bridge["railLift"], z * abs(L["posts"][0][1])), 1)
    curve.bevel_depth = bridge["railRadius"]; curve.bevel_resolution = 4; curve.use_fill_caps = True
    rail = bpy.data.objects.new("Rail", curve); bpy.context.collection.objects.link(rail)
    bpy.context.view_layer.objects.active = rail; rail.select_set(True)
    bpy.ops.object.convert(target="MESH"); rail.select_set(False)
    finish(rail, "Rail", licorice)

def striped_post(name, x, z, bottom):
    """Helical red and white stripes on one cylinder: the mesh itself twists along the helix,
    so every stripe edge is a mesh edge and stays crisp. Plus a domed red cap."""
    post = L["post"]; segments, rings, pitch, stripes = 48, 36, .046, 2
    mesh = bmesh.new()
    rows = []
    for r in range(rings + 1):
        h = post["height"] * r / rings
        twist = 2 * math.pi * h / pitch
        rows.append([mesh.verts.new(point(x + post["radius"] * math.cos(2 * math.pi * s / segments + twist), bottom + h,
                                          z + post["radius"] * math.sin(2 * math.pi * s / segments + twist))) for s in range(segments)])
    band = segments // (stripes * 2)
    for r in range(rings):
        for s in range(segments):
            face = mesh.faces.new((rows[r][s], rows[r][(s + 1) % segments], rows[r + 1][(s + 1) % segments], rows[r + 1][s]))
            face.material_index = (s // band) % 2
    mesh.faces.new(list(reversed(rows[0]))).material_index = 1
    obj_mesh = bpy.data.meshes.new(name); mesh.to_mesh(obj_mesh); mesh.free()
    obj = bpy.data.objects.new(name, obj_mesh); bpy.context.collection.objects.link(obj)
    finish(obj, name, [cane_red, cane_white])
    bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=16, radius=post["cap"], location=point(x, bottom + post["height"], z))
    cap = bpy.context.object; cap.scale = (1, 1, .85)
    finish(cap, "Post cap", cane_red)
for x, z in L["posts"]:
    striped_post("Post", x, z, base["top"])

# --- Cotton-candy trees: a caramel cone and five fluffy volumes --------------------------------
tree = L["tree"]
for tx, tz in L["trees"]:
    bpy.ops.mesh.primitive_cone_add(vertices=40, radius1=tree["trunkBottom"], radius2=tree["trunkTop"], depth=tree["trunkHeight"],
                                    location=point(tx, base["top"] + tree["trunkHeight"] / 2, tz))
    finish(bpy.context.object, "Trunk", caramel)
    r = tree["canopy"]; crown = base["top"] + tree["trunkHeight"] + r * .55
    for dx, dy, dz, s in ((0, r * .85, 0, 1.0), (-r * .8, 0, -r * .15, .9), (r * .8, 0, -r * .1, .92), (-r * .1, -r * .05, r * .8, .95), (r * .1, r * .05, -r * .8, .88)):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=5, radius=r * s, location=point(tx + dx, crown + dy, tz + dz))
        puff = bpy.context.object
        displace(puff, .006, .0035)
        finish(puff, "Cotton candy", cotton)

# --- Gumdrops: one shape, two sugar-coated materials -------------------------------------------
gum = L["gumdrop"]
for gx, gz, flavor in L["gumdrops"]:
    bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=24, radius=1, location=(0, 0, 0))
    drop = bpy.context.object
    mesh = bmesh.new(); mesh.from_mesh(drop.data)
    bmesh.ops.bisect_plane(mesh, geom=mesh.verts[:] + mesh.edges[:] + mesh.faces[:], plane_co=(0, 0, -.1), plane_no=(0, 0, 1), clear_inner=True)
    edges = [e for e in mesh.edges if e.is_boundary]
    bmesh.ops.holes_fill(mesh, edges=edges)
    for v in mesh.verts:
        v.co.z = (v.co.z + .1) / 1.1  # flat sugar-dusted base at z = 0
    mesh.to_mesh(drop.data); mesh.free()
    drop.scale = (gum["radius"], gum["radius"], gum["height"])
    drop.location = point(gx, base["top"], gz)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    apply(drop, "SUBSURF", levels=1)
    displace(drop, .0015, .0007)
    finish(drop, "Gumdrop", gum_red if flavor == "red" else gum_pink)

# --- Join by material and export ----------------------------------------------------------------
for mat in list(bpy.data.materials):
    objects = [obj for obj in bpy.context.scene.objects if obj.type == "MESH" and obj.data.materials and obj.data.materials[0] == mat]
    if not objects:
        continue
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.object.join()
    bpy.context.object.name = "Candy - " + mat.name
bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)

bpy.context.scene["description"] = "Jelly Text: candy-river diorama. Cream fondant banks, rose syrup canal, licorice bridge, barley-sugar posts, cotton-candy trees, gumdrops."
asset_dir = ROOT / "assets" / "candy"; runtime_dir = ROOT / "src" / "assets"
bpy.ops.wm.save_as_mainfile(filepath=str(asset_dir / "candy.blend"), compress=True)
bpy.ops.export_scene.gltf(filepath=str(runtime_dir / "candy.glb"), export_format="GLB", export_yup=True,
                          export_extras=True, export_cameras=False, export_lights=False, export_animations=False,
                          export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=6,
                          export_draco_position_quantization=14, export_draco_normal_quantization=10)
polygons = sum(len(obj.data.polygons) for obj in bpy.context.scene.objects if obj.type == "MESH")
print(f"Candy exported: {len(bpy.context.scene.objects)} material meshes, {polygons} source polygons")

# --- Self-review renders: face, profile, top, three-quarter, with a preview-only water plane ---
if PREVIEWS:
    out = Path(sys.argv[sys.argv.index('--out')+1]) if '--out' in sys.argv else Path(tempfile.mkdtemp(prefix='jelly-candy-previews-'))
    out.mkdir(parents=True, exist_ok=True)
    water = material("Preview water", "#ff8db0", .08)
    water.node_tree.nodes["Principled BSDF"].inputs["Alpha"].default_value = .72
    bpy.ops.mesh.primitive_plane_add(size=1, location=point(0, river["level"], 0))
    plane = bpy.context.object; plane.scale = (river["hx"] * 2, base["hz"] * 2, 1); finish(plane, "Preview water", water, False)
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"; scene.render.resolution_x = 1280; scene.render.resolution_y = 860
    scene.world.use_nodes = True
    scene.world.node_tree.nodes["Background"].inputs["Color"].default_value = (.93, .86, .76, 1)
    scene.world.node_tree.nodes["Background"].inputs["Strength"].default_value = .9
    bpy.ops.object.light_add(type="SUN", location=(1, -1, 2)); sun = bpy.context.object
    sun.data.energy = 3.2; sun.rotation_euler = (math.radians(48), math.radians(12), math.radians(32)); sun.data.angle = math.radians(8)
    bpy.ops.mesh.primitive_plane_add(size=6, location=(0, 0, -.0005)); ground = bpy.context.object
    finish(ground, "Preview ground", material("Preview ground", "#f1e4d0", .9), False)
    bpy.ops.object.camera_add(); cam = bpy.context.object; scene.camera = cam; cam.data.lens = 50
    views = {"face": ((0, .32, 1.15), (0, .05, 0)), "profil": ((1.15, .3, 0), (0, .05, 0)),
             "dessus": ((0, 1.3, .001), (0, 0, 0)), "trois-quarts": ((.78, .7, .9), (0, .04, 0))}
    for name, (eye, target) in views.items():
        cam.location = point(*eye)
        direction = Vector(point(*target)) - Vector(point(*eye))
        cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
        scene.render.filepath = str(out / f"blender-{name}.png")
        bpy.ops.render.render(write_still=True)
    print("Previews rendered in", out)
