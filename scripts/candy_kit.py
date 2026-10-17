"""Shared Blender kit for the sugar decors (Rivière rose, mini-town).

Everything works in the application's Y-up metres; `point()` converts to Blender's Z-up.
Procedural relief is baked into geometry so it survives the GLB export (no textures).
"""
import math
import bpy, bmesh
from mathutils import Vector


def point(x, y, z):
    return (x, -z, y)


def clear_scene():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)


def material(name, color, roughness=.6, sheen=0.0, coat=0.0, emission=0.0):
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
    if emission:
        shader.inputs["Emission Color"].default_value = (*linear, 1)
        shader.inputs["Emission Strength"].default_value = emission
    mat.diffuse_color = (*linear, 1)
    return mat


class Palette:
    """The sugar palette shared by every candy decor."""
    def __init__(self):
        self.cream = material("Cream fondant", "#f4dcb2", .55)
        self.cream_light = material("Icing", "#fbf1e1", .5)
        self.bed = material("Rose syrup bed", "#e7788f", .5)
        self.licorice = material("Licorice", "#2a1c19", .32, coat=.4)
        self.chocolate = material("Chocolate", "#4a2b22", .4, coat=.3)
        self.fondant = material("Pink fondant", "#ee6f98", .45, coat=.2)
        self.cane_red = material("Barley sugar red", "#e3263a", .3, coat=.5)
        self.cane_white = material("Barley sugar white", "#f7efe3", .32, coat=.5)
        self.cotton = material("Cotton candy", "#f48fbb", 1.0, sheen=.6)
        self.caramel = material("Caramel", "#c98b4c", .55)
        self.gum_red = material("Gumdrop red", "#df2c3c", .78)
        self.gum_pink = material("Gumdrop pink", "#ef5f9f", .78)
        self.glass = material("Shop window", "#5a3a34", .2, coat=.6)
        self.pastry = material("Pastry", "#d99a55", .6)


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


def soft_box(name, center, size, mat, radius=.004, plan_corner=0.0, corners=None, rotation_y=0.0):
    """Box in app space (`size` = x, y, z). `plan_corner` rounds the vertical edges at `corners` (signs)."""
    bpy.ops.mesh.primitive_cube_add(size=1, location=point(*center))
    obj = bpy.context.object
    obj.dimensions = (size[0], size[2], size[1])
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if plan_corner and corners:
        mesh = bmesh.new(); mesh.from_mesh(obj.data)
        edges = [e for e in mesh.edges if abs((e.verts[0].co - e.verts[1].co).normalized().z) > .99
                 and any(all((v.co.x > 0) == (sx > 0) and (-v.co.y > 0) == (sz > 0) for v in e.verts) for sx, sz in corners)]
        if edges:
            bmesh.ops.bevel(mesh, geom=edges, offset=plan_corner, segments=10, affect="EDGES", profile=.5)
        mesh.to_mesh(obj.data); mesh.free()
    if radius:
        apply(obj, "BEVEL", width=radius, segments=4, limit_method="ANGLE")
        apply(obj, "WEIGHTED_NORMAL", keep_sharp=True)
    if rotation_y:
        obj.rotation_euler = (0, 0, rotation_y)
    return finish(obj, name, mat)


def cylinder(name, x, y0, z, radius, height, mat, vertices=40):
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices, radius=radius, depth=height, location=point(x, y0 + height / 2, z))
    obj = bpy.context.object
    apply(obj, "BEVEL", width=min(.002, radius * .3), segments=3, limit_method="ANGLE")
    return finish(obj, name, mat)


def displace(obj, size, strength):
    tex = bpy.data.textures.new(f"{obj.name} relief", "CLOUDS")
    tex.noise_scale = size; tex.noise_depth = 2; tex.noise_basis = "BLENDER_ORIGINAL"
    mod = obj.modifiers.new("Relief", "DISPLACE")
    mod.texture = tex; mod.strength = strength; mod.mid_level = .5; mod.texture_coords = "GLOBAL"
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=mod.name)


def striped_post(pal, name, x, z, bottom, radius, height, cap, pitch=.046):
    """Helical red and white stripes: the mesh twists along the helix so stripe edges stay crisp."""
    segments, rings, stripes = 40, max(12, int(height / .002)), 2
    mesh = bmesh.new(); rows = []
    for r in range(rings + 1):
        h = height * r / rings; twist = 2 * math.pi * h / pitch
        rows.append([mesh.verts.new(point(x + radius * math.cos(2 * math.pi * s / segments + twist), bottom + h,
                                          z + radius * math.sin(2 * math.pi * s / segments + twist))) for s in range(segments)])
    band = segments // (stripes * 2)
    for r in range(rings):
        for s in range(segments):
            face = mesh.faces.new((rows[r][s], rows[r][(s + 1) % segments], rows[r + 1][(s + 1) % segments], rows[r + 1][s]))
            face.material_index = (s // band) % 2
    mesh.faces.new(list(reversed(rows[0]))).material_index = 1
    data = bpy.data.meshes.new(name); mesh.to_mesh(data); mesh.free()
    obj = bpy.data.objects.new(name, data); bpy.context.collection.objects.link(obj)
    finish(obj, name, [pal.cane_red, pal.cane_white])
    if cap:
        bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=12, radius=cap, location=point(x, bottom + height, z))
        sphere = bpy.context.object; sphere.scale = (1, 1, .85)
        finish(sphere, "Post cap", pal.cane_red)


def cotton_tree(pal, x, z, ground, trunk_bottom, trunk_top, trunk_height, canopy, detail=5):
    bpy.ops.mesh.primitive_cone_add(vertices=32, radius1=trunk_bottom, radius2=trunk_top, depth=trunk_height,
                                    location=point(x, ground + trunk_height / 2, z))
    finish(bpy.context.object, "Trunk", pal.caramel)
    r = canopy; crown = ground + trunk_height + r * .55
    for dx, dy, dz, s in ((0, r * .85, 0, 1.0), (-r * .8, 0, -r * .15, .9), (r * .8, 0, -r * .1, .92), (-r * .1, -r * .05, r * .8, .95), (r * .1, r * .05, -r * .8, .88)):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=detail, radius=r * s, location=point(x + dx, crown + dy, z + dz))
        puff = bpy.context.object
        displace(puff, .006 * canopy / .05, .0035 * canopy / .05)
        finish(puff, "Cotton candy", pal.cotton)


def gumdrop(pal, x, z, ground, radius, height, flavor):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=40, ring_count=20, radius=1, location=(0, 0, 0))
    drop = bpy.context.object
    mesh = bmesh.new(); mesh.from_mesh(drop.data)
    bmesh.ops.bisect_plane(mesh, geom=mesh.verts[:] + mesh.edges[:] + mesh.faces[:], plane_co=(0, 0, -.1), plane_no=(0, 0, 1), clear_inner=True)
    bmesh.ops.holes_fill(mesh, edges=[e for e in mesh.edges if e.is_boundary])
    for v in mesh.verts:
        v.co.z = (v.co.z + .1) / 1.1
    mesh.to_mesh(drop.data); mesh.free()
    drop.scale = (radius, radius, height); drop.location = point(x, ground, z)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    apply(drop, "SUBSURF", levels=1)
    displace(drop, .0015, .0007)
    finish(drop, "Gumdrop", pal.gum_red if flavor == "red" else pal.gum_pink)


def licorice_bridge(pal, cx, cz, bridge, deck_top, post_x, post_z, ground):
    """8 identical planks on an arch along x, 2 rails, 4 barley-sugar posts."""
    plank_w = (bridge["hx"] * 2 - bridge["gap"] * (bridge["planks"] - 1)) / bridge["planks"]
    for i in range(bridge["planks"]):
        dx = -bridge["hx"] + plank_w / 2 + i * (plank_w + bridge["gap"])
        slope = (deck_top(dx + .001) - deck_top(dx - .001)) / .002
        plank = soft_box("Plank", (cx + dx, deck_top(dx) - bridge["thickness"] / 2, cz), (plank_w, bridge["thickness"], bridge["hz"] * 2), pal.licorice, .0028)
        plank.rotation_euler = (0, -math.atan(slope), 0)
    for side in (-1, 1):
        curve = bpy.data.curves.new("Rail", "CURVE"); curve.dimensions = "3D"
        spline = curve.splines.new("POLY"); count = 24
        spline.points.add(count - 1)
        for k in range(count):
            dx = -post_x + 2 * post_x * k / (count - 1)
            spline.points[k].co = (*point(cx + dx, deck_top(min(abs(dx), bridge["hx"])) + bridge["railLift"], cz + side * post_z), 1)
        curve.bevel_depth = bridge["railRadius"]; curve.bevel_resolution = 4; curve.use_fill_caps = True
        rail = bpy.data.objects.new("Rail", curve); bpy.context.collection.objects.link(rail)
        bpy.context.view_layer.objects.active = rail; rail.select_set(True)
        bpy.ops.object.convert(target="MESH"); rail.select_set(False)
        finish(rail, "Rail", pal.licorice)
    for sx in (-1, 1):
        for sz in (-1, 1):
            striped_post(pal, "Post", cx + sx * post_x, cz + sz * post_z, ground, bridge.get("postRadius", .011), bridge.get("postHeight", .07), bridge.get("postCap", .013))


def join_by_material(prefix):
    for mat in list(bpy.data.materials):
        objects = [obj for obj in bpy.context.scene.objects if obj.type == "MESH" and obj.data.materials and obj.data.materials[0] == mat]
        if not objects:
            continue
        bpy.ops.object.select_all(action="DESELECT")
        for obj in objects:
            obj.select_set(True)
        bpy.context.view_layer.objects.active = objects[0]
        bpy.ops.object.join()
        bpy.context.object.name = f"{prefix} - {mat.name}"
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)


def render_previews(out, views, size=(1280, 860), water_planes=()):
    """Eevee self-review renders, with preview-only water planes `(x, y, z, sx, sz)`."""
    out.mkdir(parents=True, exist_ok=True)
    water = material("Preview water", "#ff8db0", .08)
    water.node_tree.nodes["Principled BSDF"].inputs["Alpha"].default_value = .72
    for x, y, z, sx, sz in water_planes:
        bpy.ops.mesh.primitive_plane_add(size=1, location=point(x, y, z))
        plane = bpy.context.object; plane.scale = (sx, sz, 1); finish(plane, "Preview water", water, False)
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"; scene.render.resolution_x, scene.render.resolution_y = size
    scene.world.use_nodes = True
    scene.world.node_tree.nodes["Background"].inputs["Color"].default_value = (.93, .86, .76, 1)
    scene.world.node_tree.nodes["Background"].inputs["Strength"].default_value = .9
    bpy.ops.object.light_add(type="SUN", location=(1, -1, 2)); sun = bpy.context.object
    sun.data.energy = 3.2; sun.rotation_euler = (math.radians(48), math.radians(12), math.radians(32)); sun.data.angle = math.radians(8)
    bpy.ops.mesh.primitive_plane_add(size=8, location=(0, 0, -.0005))
    finish(bpy.context.object, "Preview ground", material("Preview ground", "#f1e4d0", .9), False)
    bpy.ops.object.camera_add(); cam = bpy.context.object; scene.camera = cam; cam.data.lens = 50
    for name, (eye, target) in views.items():
        cam.location = point(*eye)
        cam.rotation_euler = (Vector(point(*target)) - Vector(point(*eye))).to_track_quat("-Z", "Y").to_euler()
        scene.render.filepath = str(out / f"blender-{name}.png")
        bpy.ops.render.render(write_still=True)
