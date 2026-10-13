"""Author the miniature salon in Blender and export its reusable, texture-free GLB.

Run through Portly: Blender --background --factory-startup --python scripts/build-salon.py
Coordinates below use the application's Y-up space; Blender's export restores Y-up.
"""
from pathlib import Path
import math
import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[1]
bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)

def point(x, y, z):
    return (x, -z, y)

def material(name, color, roughness=.8, metal=0, emission=0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF")
    rgb = tuple(int(color[i:i+2], 16) / 255 for i in (1, 3, 5))
    # Blender and glTF store linear base colors.
    linear = tuple(c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4 for c in rgb)
    shader.inputs["Base Color"].default_value = (*linear, 1)
    shader.inputs["Roughness"].default_value = roughness
    shader.inputs["Metallic"].default_value = metal
    shader.inputs["Emission Color"].default_value = (*linear, 1)
    shader.inputs["Emission Strength"].default_value = emission
    mat.diffuse_color = (*linear, 1)
    return mat

plaster = material("Warm plaster", "#e7dece")
trim = material("Ivory trim", "#f4eddf")
fabric = material("Sage upholstery", "#a5b299", .94)
seam = material("Upholstery seams", "#829179", .95)
pillow = material("Cream linen", "#e9dec7", .98)
clay = material("Terracotta", "#bf826a", .9)
oak = material("Honey oak", "#a67e57", .7)
brass = material("Brushed brass", "#b5a174", .5, .55)
leaf = material("Olive leaves", "#71865d", .78)
leaf_light = material("Young leaves", "#92a276", .8)
soil = material("Soil", "#574d3c")
sky = material("Window daylight", "#dcebef", .9, emission=.35)
art = material("Warm ochre", "#d8b073")

def finish(obj, name, mat, smooth=True):
    obj.name = name
    obj.data.materials.append(mat)
    if smooth:
        for face in obj.data.polygons:
            face.use_smooth = True
    return obj

def box(name, center, size, mat, radius=.004):
    bpy.ops.mesh.primitive_cube_add(size=1, location=point(*center))
    obj = bpy.context.object
    obj.dimensions = (size[0], size[2], size[1])
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if radius:
        bevel = obj.modifiers.new("Soft edges", "BEVEL")
        bevel.width = min(radius, min(size) * .45)
        bevel.segments = 4
        bpy.ops.object.modifier_apply(modifier=bevel.name)
        weighted = obj.modifiers.new("Weighted normals", "WEIGHTED_NORMAL")
        weighted.keep_sharp = True
        bpy.ops.object.modifier_apply(modifier=weighted.name)
    return finish(obj, name, mat)

def cone(name, center, height, bottom, top, mat, vertices=32):
    bpy.ops.mesh.primitive_cone_add(vertices=vertices, radius1=bottom, radius2=top,
                                  depth=height, location=point(*center))
    return finish(bpy.context.object, name, mat)

def rod(name, start, end, radius, mat, vertices=12):
    a, b = Vector(point(*start)), Vector(point(*end))
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices, radius=radius, depth=(b-a).length,
                                      location=(a+b)/2)
    obj = bpy.context.object
    obj.rotation_mode = "QUATERNION"
    obj.rotation_quaternion = (b-a).to_track_quat("Z", "Y")
    return finish(obj, name, mat)

def ellipsoid(name, center, scale, mat, direction=None):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=10, radius=1, location=point(*center))
    obj = bpy.context.object
    obj.scale = (scale[0], scale[2], scale[1])
    if direction:
        obj.rotation_mode = "QUATERNION"
        obj.rotation_quaternion = Vector(point(*direction)).to_track_quat("Z", "Y")
        obj.scale = (scale[0], scale[2], scale[1])
    return finish(obj, name, mat)

# Two open walls leave the foreground and orbiting camera unobstructed.
box("Back wall", (.08, .215, -.425), (1.16, .43, .016), plaster, .003)
box("Back skirting", (.08, .015, -.414), (1.16, .03, .009), trim, .001)
# Left wall surrounds a real opening rather than painting a window on a slab.
box("Left wall lower", (-.5, .085, -.10), (.016, .17, .65), plaster, .001)
box("Left wall upper", (-.5, .407, -.10), (.016, .046, .65), plaster, .001)
box("Left wall back", (-.5, .277, -.374), (.016, .214, .102), plaster, .001)
box("Left wall front", (-.5, .277, .109), (.016, .214, .232), plaster, .001)
box("Left skirting", (-.486, .015, -.10), (.009, .03, .65), trim, .001)
box("Daylight", (-.511, .277, -.22), (.006, .206, .206), sky, 0)
for z in (-.328, -.112):
    box("Window upright", (-.484, .277, z), (.016, .224, .010), trim, .002)
for y in (.17, .384):
    box("Window lintel", (-.484, y, -.22), (.016, .010, .226), trim, .002)
box("Window mullion", (-.480, .277, -.22), (.014, .210, .007), trim, .001)
box("Window crossbar", (-.480, .277, -.22), (.014, .007, .210), trim, .001)
box("Window sill", (-.467, .165, -.22), (.046, .009, .242), oak, .002)
rod("Curtain rail", (-.449, .399, -.363), (-.449, .399, -.077), .003, brass)
for z0 in (-.358, -.101):
    vertices, faces = [], []
    for row in range(2):
        for col in range(25):
            t = col / 24
            vertices.append(point(-.453 + math.sin(t * math.pi * 6) * .007,
                                  .392 - row * .239, z0 + t * .035))
    for col in range(24):
        faces.append((col, col+1, col+26, col+25))
    mesh = bpy.data.meshes.new("Curtain folds")
    mesh.from_pydata(vertices, [], faces)
    obj = bpy.data.objects.new("Linen curtain", mesh)
    bpy.context.collection.objects.link(obj)
    finish(obj, "Linen curtain", pillow)

# A low, generous sofa. Rounded seat pads and the piping carry its scale.
for x in (-.209, .149):
    for z in (-.345, -.235):
        cone("Sofa oak foot", (x, .016, z), .032, .007, .0055, oak, 12)
box("Sofa base", (-.03, .050, -.29), (.43, .048, .168), fabric, .016)
box("Sofa back", (-.03, .123, -.359), (.43, .146, .048), fabric, .021)
for x in (-.226, .166):
    box("Sofa arm", (x, .095, -.29), (.040, .094, .168), fabric, .018)
for x in (-.125, .065):
    box("Seat piping", (x, .077, -.280), (.184, .005, .132), seam, .002)
    box("Seat cushion", (x, .086, -.280), (.183, .030, .131), fabric, .013)
    box("Back cushion", (x, .139, -.330), (.181, .091, .044), fabric, .019)
for x, mat, angle in ((-.161, pillow, -.13), (.093, clay, .13)):
    obj = box("Loose pillow", (x, .139, -.296), (.071, .068, .023), mat, .014)
    obj.rotation_euler[1] = angle

# Side table, a pair of books and a ceramic cup.
cone("Side table top", (.293, .088, -.267), .012, .051, .051, oak)
for x, z in ((.266, -.285), (.320, -.285), (.293, -.239)):
    rod("Table leg", (x, .004, z), (x, .083, z), .004, oak)
box("Book ochre", (.28, .098, -.267), (.048, .008, .033), art, .001)
box("Book ivory", (.279, .105, -.267), (.043, .006, .030), trim, .001)
cone("Cup", (.318, .105, -.251), .018, .007, .009, trim, 20)
cone("Cup coffee", (.318, .1142, -.251), .0006, .007, .007, soil, 20)

# Slender brass floor lamp and an opaque linen shade.
cone("Lamp base", (.393, .005, -.337), .010, .026, .025, brass)
rod("Lamp stem", (.393, .01, -.337), (.393, .276, -.337), .003, brass)
cone("Linen lampshade", (.393, .281, -.337), .066, .052, .034, pillow)
cone("Shade rim", (.393, .248, -.337), .003, .052, .052, trim)

# Terracotta pot and distinct curved leaves; no image cards or alpha textures.
cone("Plant pot", (-.343, .032, -.282), .064, .029, .042, clay)
cone("Pot rim", (-.343, .061, -.282), .009, .043, .043, clay)
cone("Pot soil", (-.343, .0655, -.282), .002, .038, .038, soil)
for i in range(9):
    angle = i * 2.39996
    height = .118 + (i % 3) * .026
    dx, dz = math.cos(angle) * .047, math.sin(angle) * .047
    start = (-.343, .066, -.282)
    tip = (-.343 + dx, height + .036, -.282 + dz)
    rod("Plant stem", start, tip, .0014, leaf, 8)
    center = (tip[0] + dx*.18, tip[1]+.013, tip[2]+dz*.18)
    ellipsoid("Leaf", center, (.019, .039, .005), leaf if i%2 else leaf_light,
              (dx, .058, dz))

# Framed abstract print, built as simple physical inlays in a wooden frame.
box("Art frame", (-.035, .305, -.407), (.151, .133, .012), oak, .003)
box("Art paper", (-.035, .305, -.3995), (.135, .117, .002), pillow, .0005)
ellipsoid("Print sun", (-.067, .324, -.3975), (.023, .023, .001), art)
box("Print clay field", (-.004, .284, -.397), (.054, .041, .001), clay, .013)

# Join same-material decor to keep the runtime draw count low.
for mat in list(bpy.data.materials):
    objects = [obj for obj in bpy.context.scene.objects if obj.type == "MESH" and obj.data.materials and obj.data.materials[0] == mat]
    if not objects:
        continue
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.object.join()
    bpy.context.object.name = "Salon - " + mat.name

bpy.context.scene.world.color = (.4, .4, .4)
bpy.context.scene["description"] = "Jelly Text: warm miniature salon. Open foreground, sage sofa, linen, oak, terracotta."
asset_dir = ROOT / "assets" / "salon"
runtime_dir = ROOT / "src" / "assets"
asset_dir.mkdir(parents=True, exist_ok=True)
runtime_dir.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=str(asset_dir / "salon.blend"), compress=True)
bpy.ops.export_scene.gltf(filepath=str(runtime_dir / "salon.glb"), export_format="GLB",
                          export_yup=True, export_extras=True, export_cameras=False,
                          export_lights=False, export_animations=False)
triangles = sum(len(obj.data.polygons) for obj in bpy.context.scene.objects if obj.type == "MESH")
print(f"Salon exported: {len(bpy.context.scene.objects)} material meshes, {triangles} source polygons")
