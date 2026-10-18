"""Shared Blender kit for the sugar decors (Rivière rose, mini-town).

Everything works in the application's Y-up metres; `point()` converts to Blender's Z-up.
Procedural relief is baked into geometry so it survives the GLB export (no textures).
"""
import math
import bpy, bmesh
from mathutils import Vector, Matrix, noise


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
    # Work on a local BMesh: thousands of bpy.ops modifier applications would reevaluate
    # every existing object for every window/tile, making the authoring cost quadratic.
    mesh = bmesh.new(); bmesh.ops.create_cube(mesh, size=1)
    for v in mesh.verts:
        v.co.x *= size[0]; v.co.y *= size[2]; v.co.z *= size[1]
    if plan_corner and corners:
        edges = [e for e in mesh.edges if abs((e.verts[0].co - e.verts[1].co).normalized().z) > .99
                 and any(all((v.co.x > 0) == (sx > 0) and (-v.co.y > 0) == (sz > 0) for v in e.verts) for sx, sz in corners)]
        if edges:
            bmesh.ops.bevel(mesh, geom=edges, offset=plan_corner, segments=10, affect="EDGES", profile=.5)
    if radius:
        mesh.normal_update()
        bevel = bmesh.ops.bevel(mesh, geom=[e for e in mesh.edges if e.calc_face_angle(0) > .3], offset=min(radius, min(size) * .49), segments=2, affect="EDGES", profile=.5, clamp_overlap=True)
        for face in bevel["faces"]:
            face.smooth = True
    bmesh.ops.recalc_face_normals(mesh, faces=list(mesh.faces))
    data = bpy.data.meshes.new(name); mesh.to_mesh(data); mesh.free()
    obj = bpy.data.objects.new(name, data); bpy.context.collection.objects.link(obj)
    obj.matrix_world = Matrix.Translation(Vector(point(*center))) @ Matrix.Rotation(rotation_y, 4, "Z")
    return finish(obj, name, mat, smooth=False)


def cylinder(name, x, y0, z, radius, height, mat, vertices=40):
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices, radius=radius, depth=height, location=point(x, y0 + height / 2, z))
    obj = bpy.context.object
    apply(obj, "BEVEL", width=min(.002, radius * .3), segments=3, limit_method="ANGLE")
    return finish(obj, name, mat)


def displace(obj, size, strength):
    # Deterministic, baked world-space grain without reevaluating the entire scene.
    obj.data.update()
    for v in obj.data.vertices:
        world = obj.matrix_world @ v.co
        v.co += v.normal * (noise.noise(world / size) * strength * .5)
    obj.data.update()


def striped_post(pal, name, x, z, bottom, radius, height, cap, pitch=.046):
    """Helical red and white stripes: the mesh twists along the helix so stripe edges stay crisp."""
    segments, rings, stripes = 24, max(12, int(height / .004)), 2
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


def cotton_tree(pal, x, z, ground, trunk_bottom, trunk_top, trunk_height, canopy, detail=5, puffs=5):
    mesh = bmesh.new(); bmesh.ops.create_cone(mesh, cap_ends=True, segments=32, radius1=trunk_bottom, radius2=trunk_top, depth=trunk_height)
    data = bpy.data.meshes.new("Trunk"); mesh.to_mesh(data); mesh.free()
    trunk = bpy.data.objects.new("Trunk", data); bpy.context.collection.objects.link(trunk)
    trunk.matrix_world = Matrix.Translation(Vector(point(x, ground + trunk_height / 2, z)))
    finish(trunk, "Trunk", pal.caramel)
    r = canopy; crown = ground + trunk_height + r * .55
    crowns = ((0, r * .85, 0, 1.0), (-r * .8, 0, -r * .15, .9), (r * .8, 0, -r * .1, .92), (-r * .1, -r * .05, r * .8, .95), (r * .1, r * .05, -r * .8, .88))
    if puffs == 3:
        crowns = ((0, r * .8, 0, 1), (-r * .65, 0, 0, .9), (r * .65, 0, 0, .9))
    for dx, dy, dz, s in crowns:
        mesh = bmesh.new(); bmesh.ops.create_icosphere(mesh, subdivisions=detail, radius=r * s)
        data = bpy.data.meshes.new("Cotton candy"); mesh.to_mesh(data); mesh.free()
        puff = bpy.data.objects.new("Cotton candy", data); bpy.context.collection.objects.link(puff)
        puff.matrix_world = Matrix.Translation(Vector(point(x + dx, crown + dy, z + dz)))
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


def tube(name, coords, radius, mat):
    closed = len(coords) > 2 and (Vector(coords[0]) - Vector(coords[-1])).length < 1e-7
    if closed:
        coords = coords[:-1]
    curve = bpy.data.curves.new(name, "CURVE"); curve.dimensions = "3D"
    spline = curve.splines.new("POLY"); spline.points.add(len(coords) - 1)
    spline.use_cyclic_u = closed
    for p, co in zip(spline.points, coords):
        p.co = (*point(*co), 1)
    curve.bevel_depth = radius; curve.bevel_resolution = 1; curve.use_fill_caps = not closed
    obj = bpy.data.objects.new(name, curve); bpy.context.collection.objects.link(obj)
    bpy.ops.object.select_all(action="DESELECT"); obj.select_set(True)
    bpy.context.view_layer.objects.active = obj; bpy.ops.object.convert(target="MESH")
    return finish(bpy.context.object, name, mat)


def arch(name, x, bottom, z, width, height, depth, mat):
    """Extruded rectangle topped with a semicircle, facing +z."""
    r = width / 2
    outline = [(-r, 0), (r, 0)] + [(r * math.cos(a), height - r + r * math.sin(a)) for a in (i * math.pi / 12 for i in range(13))]
    verts = [point(x + dx, bottom + dy, z + side * depth / 2) for side in (-1, 1) for dx, dy in outline]
    n = len(outline)
    faces = [tuple(reversed(range(n))), tuple(range(n, 2 * n))] + [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)]
    data = bpy.data.meshes.new(name); data.from_pydata(verts, [], faces); data.update()
    obj = bpy.data.objects.new(name, data); bpy.context.collection.objects.link(obj)
    return finish(obj, name, mat, False)


def sphere(name, center, size, mat, segments=16, rings=8):
    mesh = bmesh.new(); bmesh.ops.create_uvsphere(mesh, u_segments=segments, v_segments=rings, radius=1)
    data = bpy.data.meshes.new(name); mesh.to_mesh(data); mesh.free()
    obj = bpy.data.objects.new(name, data); bpy.context.collection.objects.link(obj)
    obj.matrix_world = Matrix.Translation(Vector(point(*center))) @ Matrix.Diagonal(Vector((size[0], size[2], size[1], 1)))
    return finish(obj, name, mat)


def facade_variant(identifier):
    return sum((i + 1) * ord(c) for i, c in enumerate(identifier)) % 3


def window(pal, x, y, z, arched=False, turn=0, scale=1):
    before = set(bpy.context.scene.objects)
    if arched:
        arch("Window icing", x, y - .013, z, .024, .03, .005, pal.cream_light)
        arch("Window glass", x, y - .01, z + .003, .018, .024, .003, pal.glass)
    else:
        soft_box("Window icing", (x, y, z), (.024, .026, .005), pal.cream_light, .001)
        soft_box("Window glass", (x, y, z + .003), (.018, .02, .003), pal.glass, .0005)
    for k, size in enumerate(((.002, .023, .002), (.019, .002, .002))):
        soft_box("Window mullion", (x, y, z + .005 + k * .0003), size, pal.cream_light, .0004)
    soft_box("Iced sill", (x, y - .014, z + .002), (.028, .004, .009), pal.cream_light, .001)
    if turn or scale != 1:
        origin = Vector(point(x, 0, z))
        pivot = Vector(point(x, y, z))
        matrix = (Matrix.Translation(origin) @ Matrix.Rotation(turn, 4, "Z") @ Matrix.Translation(-origin)
                  @ Matrix.Translation(pivot) @ Matrix.Scale(scale, 4) @ Matrix.Translation(-pivot))
        for obj in set(bpy.context.scene.objects) - before:
            obj.matrix_world = matrix @ obj.matrix_world


def roof_patch(name, b, x0, x1, z0, z1, rise, ground, thickness, mat, inset=0, bulge=0):
    """Vertical extrusion: its upper plane is exactly the physics ramp, minus inset."""
    def y(x): return ground + b["h"] + rise * (1 - abs(x) / (b["w"] / 2)) - inset
    corners = [(b["x"] + x, y(x), b["z"] + z) for x, z in ((x0, z0), (x1, z0), (x1, z1), (x0, z1))]
    verts = [point(x, h - down, z) for down in (0, thickness) for x, h, z in corners]
    faces = [(3, 2, 1, 0), (4, 5, 6, 7), (1, 5, 4, 0), (2, 6, 5, 1), (3, 7, 6, 2), (0, 4, 7, 3)]
    if bulge:
        verts.append(point(b["x"] + (x0 + x1) / 2, y((x0 + x1) / 2) + bulge, b["z"] + (z0 + z1) / 2))
        faces = [(3, 2, 8), (2, 1, 8), (1, 0, 8), (0, 3, 8)] + faces[1:]
    data = bpy.data.meshes.new(name)
    data.from_pydata(verts, [], faces)
    data.update(); obj = bpy.data.objects.new(name, data); bpy.context.collection.objects.link(obj)
    finish(obj, name, mat, False)
    obj["walk_roof"] = b["id"]
    return obj


def house(pal, b):
    """All house/shop dimensions are copied from the exported layout, never invented here."""
    top, rise = b["ground"], b["roofRise"]
    w, d, h, x, z = (b[k] for k in ("w", "d", "h", "x", "z"))
    variant = facade_variant(b["id"]); front = z + d / 2
    soft_box("Walls", (x, top + h / 2, z), (w, h, d), pal.cream, .004)
    soft_box("Iced plinth", (x, top + .004, z), (w + .006, .008, d + .006), pal.cream_light, .002)
    # Gables, ridge along z. The shell ends beneath the walkable roof surface.
    verts = [point(x + dx, top + h - .006 + dy, z + dz) for dz in (-d / 2 + .001, d / 2 - .001) for dx, dy in ((-w / 2 + .001, 0), (w / 2 - .001, 0), (0, rise))]
    data = bpy.data.meshes.new("Gables"); data.from_pydata(verts, [], [(0, 2, 1), (3, 4, 5), (0, 1, 4, 3), (1, 2, 5, 4), (2, 0, 3, 5)])
    obj = bpy.data.objects.new("Gables", data); bpy.context.collection.objects.link(obj); finish(obj, "Gables", pal.cream, False)
    for side in (-1, 1):
        lo, hi = sorted((0, side * (w / 2 + .008)))
        if b["roof"] == "chocolate":
            roof_patch("Chocolate backing", b, lo, hi, -d / 2 - .008, d / 2 + .008, rise, top, .009, pal.chocolate, .0015)
            # 22 mm squares, 2 mm grooves; the cut edge squares close the tablet.
            cosine = 1 / math.sqrt(1 + (2 * rise / w) ** 2)
            pitch = .024 * cosine
            nx, nz = math.ceil((hi - lo) / pitch), math.ceil((d + .016) / .024)
            for i in range(nx):
                for j in range(nz):
                    a, c = lo + i * pitch + .001 * cosine, min(hi - .0005, lo + i * pitch + .023 * cosine)
                    p, q = -d / 2 - .008 + j * .024 + .001, min(d / 2 + .0075, -d / 2 - .008 + j * .024 + .023)
                    if c > a and q > p:
                        tile = roof_patch("Chocolate square", b, a, c, p, q, rise, top, .009, pal.chocolate)
                        mesh = bmesh.new(); mesh.from_mesh(tile.data)
                        bmesh.ops.bevel(mesh, geom=list(mesh.edges), offset=.0006, segments=2, affect="EDGES")
                        bmesh.ops.recalc_face_normals(mesh, faces=list(mesh.faces))
                        mesh.to_mesh(tile.data); mesh.free()
        else:
            roof_patch("Fondant roof", b, lo, hi, -d / 2 - .008, d / 2 + .008, rise, top, .007, pal.fondant, bulge=.0015)
            count = math.ceil((d + .016) / .02)
            # Scallops hang below the eaves, outside the walking rectangle.
            for j in range(count):
                sphere("Fondant scallop", (x + side * (w / 2 + .005), top + h - .008, z - d / 2 + (j + .5) * d / count), (.006, .01, .01), pal.fondant)
        tube("Eaves icing", [(x + side * w / 2, top + h - .010, z - d / 2), (x + side * w / 2, top + h - .010, z + d / 2)], .003, pal.cream_light)
    if b["roof"] == "fondant":
        tube("Fondant ridge", [(x, top + h + rise - .0015, z - d / 2 - .008), (x, top + h + rise - .0015, z + d / 2 + .008)], .003, pal.fondant)
        for side in (-1, 1):
            sphere("Fondant ridge cap", (x, top + h + rise - .0015, z + side * (d / 2 + .008)), (.003,) * 3, pal.fondant)
    for face in (-1, 1):
        tube("Gable icing", [(x - w / 2, top + h - .012, z + face * (d / 2 + .001)), (x, top + h + rise - .012, z + face * (d / 2 + .001)), (x + w / 2, top + h - .012, z + face * (d / 2 + .001))], .003, pal.cream_light)
    shop = b["kind"] in ("bakery", "patisserie", "tea")
    door_x = x - w * .32 if shop else x + (variant - 1) * .012
    arch("Iced door arch", door_x, top, front + .001, .032, .054, .006, pal.cream_light)
    arch("Chocolate door", door_x, top, front + .005, .026, .048, .004, pal.chocolate)
    sphere("Caramel handle", (door_x + .008, top + .022, front + .009), (.0022, .0022, .0022), pal.caramel)
    # Shallow decorative steps stay within 2 mm of the unchanged bank support.
    for depth, height in ((.016, .001), (.009, .002)):
        soft_box("Cream step", (door_x, top + height / 2, front + depth / 2), (.039, height, depth), pal.cream_light, .0003)
    for sx in (-1, 1):
        window(pal, x + sx * w * .35, top + (.073 if shop else h * (.64 if variant != 2 else .7)), front + .002, variant == 1, scale=.8 if shop else 1)
        window(pal, x + sx * (w / 2 + .002), top + h * .58, z, variant != 0, sx * math.pi / 2)
    if b["kind"] in ("house", "tea"):
        cx, cz, lift = (-.34, -.34, .32) if b["kind"] == "tea" else (.22, -.2, .4)
        striped_post(pal, "Chimney", x + w * cx, z + d * cz, top + h + rise * lift, .009, .045, .010, pitch=.03)
    return variant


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


def render_previews(out, views, size=(1280, 860), water_planes=(), cpu=False):
    """Eevee self-review renders, with preview-only water planes `(x, y, z, sx, sz)`."""
    out.mkdir(parents=True, exist_ok=True)
    water = material("Preview water", "#ff8db0", .08)
    water.node_tree.nodes["Principled BSDF"].inputs["Alpha"].default_value = .72
    for x, y, z, sx, sz in water_planes:
        bpy.ops.mesh.primitive_plane_add(size=1, location=point(x, y, z))
        plane = bpy.context.object; plane.scale = (sx, sz, 1); finish(plane, "Preview water", water, False)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES" if cpu else "BLENDER_EEVEE"
    if cpu:
        scene.cycles.device = "CPU"; scene.cycles.samples = 16; scene.cycles.use_denoising = True
        scene.render.threads_mode = "FIXED"; scene.render.threads = 4
    scene.render.resolution_x, scene.render.resolution_y = size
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
