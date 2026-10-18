"""Bake town or candy global illumination with one shared day/night UV atlas pipeline.

Run after build-town.py or build-candy.py, through Portly:
  Blender --background --factory-startup --python scripts/bake-decor.py -- --decor town|candy --samples 128 --size 2048 --with-night

--with-night (also --night) always bakes day and night together on one UV packing and exports once.
--probes-only updates only the town's existing daytime probe grid, without touching either atlas.
--cpu avoids native Metal shader-cache compilation on machines where that backend crashes.

What is baked is what the real-time renderer cannot do cheaply: sky light occluded by the town
(ambient occlusion of the sky dome) and coloured bounce light from both the sky and the sun.
The sun's direct light and its shadows stay real-time, so the jellies keep casting them; nothing
is counted twice. Outputs:
- src/assets/<decor>.glb with a second UV set (TEXCOORD_1) for both atlases;
- src/assets/<decor>-lightmap[-night].webp (irradiance x 0.5, sRGB-encoded; the app restores the scale);
- src/assets/town-probes.json: an 8 x 6 grid of L2 spherical-harmonic radiance probes over the town,
  plus an open-sky reference, which tint the jellies' reflections (src/graphics/irradiance-probes.ts).
"""
from pathlib import Path
import hashlib, json, math, sys, tempfile, time
import bpy, mathutils
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
def option(name, default):
    return int(args[args.index(name) + 1]) if name in args else default
SAMPLES, SIZE = option("--samples", 256), option("--size", 2048)
PROBES_ONLY = "--probes-only" in args
WITH_NIGHT = "--with-night" in args or "--night" in args
if WITH_NIGHT and PROBES_ONLY: raise SystemExit("La nuit exige la cuisson conjointe de jour pour partager les UV.")
DECOR = args[args.index("--decor") + 1] if "--decor" in args else "town"
if DECOR not in ("town", "candy"): raise SystemExit("--decor must be town or candy")
if DECOR == "candy" and PROBES_ONLY: raise SystemExit("--probes-only is only available for town")
night_manifest = None
LIGHTMAP_SCALE = .5  # stored irradiance; the app multiplies back by 1 / LIGHTMAP_SCALE
PROBE_GRID, PROBE_RES, PROBE_SAMPLES = (8, 6), (64, 32), 64

bpy.ops.wm.open_mainfile(filepath=str(ROOT / "assets" / DECOR / f"{DECOR}.blend"))
scene = bpy.context.scene
meshes = [obj for obj in scene.objects if obj.type == "MESH"]
layout = json.loads((ROOT / "assets" / DECOR / "layout.json").read_text())

if DECOR == "candy":
    # Adapt the small river's authored plan; neither physics nor its JSON is rewritten.
    river = layout["river"]
    river["segments"] = [{"x0":-river["hx"],"x1":river["hx"],"z0":-layout["base"]["hz"],"z1":layout["base"]["hz"]}]
    post = layout["post"]
    layout["lamps"] = [{"x":x,"z":z,"height":post["height"]+post["cap"],"globe":post["cap"]*.75} for x,z in layout["posts"]]

# --- Cycles on the GPU when available -------------------------------------------------------
scene.render.engine = "CYCLES"
prefs = bpy.context.preferences.addons["cycles"].preferences
scene.cycles.device = "CPU"
for backend in (() if "--cpu" in args else ("METAL", "OPTIX", "CUDA", "HIP")):
    try:
        prefs.compute_device_type = backend; prefs.get_devices()
        if any(device.type != "CPU" for device in prefs.devices):
            for device in prefs.devices: device.use = True
            scene.cycles.device = "GPU"; print(f"Cycles on {backend}", flush=True); break
    except TypeError:
        continue
print(f"Cycles device: {scene.cycles.device}", flush=True)
scene.cycles.samples = SAMPLES
scene.render.bake.margin = 4

# --- Bounce-only helpers: the cream ground and the rose water, never exported ----------------
def helper_plane(name, size, location, color, scale=(1, 1, 1)):
    bpy.ops.mesh.primitive_plane_add(size=size, location=location)
    plane = bpy.context.object; plane.name = name; plane.scale = scale
    mat = bpy.data.materials.new(name); mat.use_nodes = True
    mat.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (*color, 1)
    mat.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = .9
    plane.data.materials.append(mat)
    return plane
helpers = [helper_plane("Bake ground", 8, (0, 0, -.0005), (.86, .76, .62))]
for seg in layout["river"]["segments"]:
    helpers.append(helper_plane("Bake water", 1, ((seg["x0"] + seg["x1"]) / 2, -(seg["z0"] + seg["z1"]) / 2, layout["river"]["level"]),
                                (.92, .38, .52), (seg["x1"] - seg["x0"], seg["z1"] - seg["z0"], 1)))

# The warm sky and the sun, in the direction of the app's key light ("soft" preset).
world = scene.world or bpy.data.worlds.new("Bake sky"); scene.world = world; world.use_nodes = True
background = next(node for node in world.node_tree.nodes if node.type == "BACKGROUND")
background.inputs["Color"].default_value = (.96, .9, .82, 1)
az, el = math.radians(-22), math.radians(52)
bpy.ops.object.light_add(type="SUN", location=(0, 0, 2)); sun = bpy.context.object
sun.data.angle = math.radians(6)
direction = (math.sin(az) * math.cos(el), -math.cos(az) * math.cos(el), math.sin(el))  # app (x, y, z) -> Blender (x, -z, y)
sun.rotation_euler = (mathutils.Vector(direction).to_track_quat("Z", "Y")).to_euler()
SKY, SUN = 1.0, 3.0

def bake_lightmap():
    # One shared lightmap UV space: equal texel density, one packing scaled to fill the atlas (~55 %, 5 texels/cm).
    for obj in meshes:
        if not obj.data.uv_layers: obj.data.uv_layers.new(name="UVMap")  # keep the lightmap on TEXCOORD_1
        uv = obj.data.uv_layers.get("Lightmap") or obj.data.uv_layers.new(name="Lightmap")
        obj.data.uv_layers.active = uv
    bpy.ops.object.select_all(action="DESELECT")
    for obj in meshes: obj.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0, area_weight=0, correct_aspect=True, scale_to_bounds=False)
    bpy.ops.uv.average_islands_scale()
    bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method="FRACTION", margin=.002, shape_method="CONCAVE")
    bpy.ops.object.mode_set(mode="OBJECT")

    def target(image):
        for obj in meshes:
            for mat in obj.data.materials:
                mat.use_nodes = True
                nodes = mat.node_tree.nodes
                node = nodes.get("Lightmap target") or nodes.new("ShaderNodeTexImage")
                node.name = "Lightmap target"; node.image = image
                uv = nodes.get("Lightmap uv") or nodes.new("ShaderNodeUVMap")
                uv.name = "Lightmap uv"; uv.uv_map = "Lightmap"
                mat.node_tree.links.new(uv.outputs["UV"], node.inputs["Vector"])
                nodes.active = node

    def bake(name, use_direct, use_indirect):
        started = time.time()
        image = bpy.data.images.new(name, SIZE, SIZE, float_buffer=True)
        target(image)
        bpy.ops.object.select_all(action="DESELECT")
        for obj in meshes: obj.select_set(True)
        bpy.context.view_layer.objects.active = meshes[0]
        bpy.ops.object.bake(type="DIFFUSE", pass_filter={f for f, on in (("DIRECT", use_direct), ("INDIRECT", use_indirect)) if on},
                            use_selected_to_active=False, margin=4)
        pixels = np.empty(SIZE * SIZE * 4, np.float32); image.pixels.foreach_get(pixels)
        print(f"{name}: {time.time() - started:.0f} s", flush=True)
        return pixels.reshape(SIZE, SIZE, 4)

    # Pass A: the sky dome, occluded by the town, plus its bounces. Pass B: the sun's bounce only.
    background.inputs["Strength"].default_value = SKY; sun.data.energy = 0
    sky = bake("Bake sky", True, True)
    background.inputs["Strength"].default_value = 0; sun.data.energy = SUN
    bounce = bake("Bake sun bounce", False, True)

    def save_atlas(lightmap, name):
        out = bpy.data.images.new(name, SIZE, SIZE, alpha=False, float_buffer=True)
        out.pixels.foreach_set(np.concatenate([np.clip(lightmap, 0, 1), np.ones((SIZE, SIZE, 1), np.float32)], axis=2).ravel())
        # Standard writes linear irradiance as sRGB bytes, retaining the shadow steps.
        scene.view_settings.view_transform = "Standard"; scene.view_settings.look = "None"
        scene.view_settings.exposure = 0; scene.view_settings.gamma = 1
        settings = scene.render.image_settings
        settings.file_format = "WEBP"; settings.color_mode = "RGB"; settings.quality = 88
        path = ROOT / "src" / "assets" / f"{name}.webp"
        out.save_render(str(path), scene=scene)
        return path

    lightmap = (sky + bounce)[..., :3] * LIGHTMAP_SCALE
    save_atlas(lightmap, f"{DECOR}-lightmap")
    print(f"Lightmap: mean irradiance {float(lightmap.mean() / LIGHTMAP_SCALE):.3f}, max {float(lightmap.max() / LIGHTMAP_SCALE):.3f}")
    if WITH_NIGHT:
        # A third pass on precisely the same UV layer. Nothing is repacked or exported between passes.
        global night_manifest
        previous_color = background.inputs["Color"].default_value[:]
        energies = [(obj, obj.data.energy) for obj in scene.objects if obj.type == "LIGHT"]
        for obj, _energy in energies: obj.data.energy = 0
        background.inputs["Color"].default_value = (.07, .11, .28, 1)
        background.inputs["Strength"].default_value = .2
        emitters, windows = [], []
        def emitter(name, location, radius, rgb, strength):
            bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=12, radius=radius, location=location)
            obj = bpy.context.object; obj.name = name; emitters.append(obj)
            mat = bpy.data.materials.new(name); mat.use_nodes = True
            nodes = mat.node_tree.nodes; emission = nodes.new("ShaderNodeEmission")
            emission.inputs["Color"].default_value = (*rgb, 1); emission.inputs["Strength"].default_value = strength
            mat.node_tree.links.new(emission.outputs[0], nodes["Material Output"].inputs["Surface"])
            obj.data.materials.append(mat)
        top = layout["base"]["top"]
        for i, lamp in enumerate(layout["lamps"]):
            emitter(f"Bake night lamp {i}", (lamp["x"], -lamp["z"], top + lamp["height"] + lamp["globe"]), lamp["globe"] * 1.13, (1, .47, .19), 30)
        if DECOR == "town":
            f = layout["fountain"]; scale = f["statueScale"]
            emitter("Bake night statue", (f["x"], -f["z"], top + f["pedestal"]["height"] + .035 * scale), .04 * scale, (1, .19, .43), 8)
        for mat in bpy.data.materials:
            if mat.name != "Shop window" or not mat.use_nodes: continue
            bsdf = mat.node_tree.nodes.get("Principled BSDF")
            windows.append((bsdf, bsdf.inputs["Emission Color"].default_value[:], bsdf.inputs["Emission Strength"].default_value))
            bsdf.inputs["Emission Color"].default_value = (1, .48, .20, 1)
            bsdf.inputs["Emission Strength"].default_value = 3
        night_path = save_atlas(bake("Bake night", True, True)[..., :3] * LIGHTMAP_SCALE, f"{DECOR}-lightmap-night")
        # CPU verification samples real atlas pixels at wall triangle centres, stratified by distance.
        near, far = [], []
        for obj in meshes:
            obj.data.calc_loop_triangles(); uv = obj.data.uv_layers["Lightmap"].data
            for tri in obj.data.loop_triangles:
                normal = obj.matrix_world.to_3x3() @ tri.normal
                if abs(normal.z) > .4: continue
                centre = sum((obj.matrix_world @ obj.data.vertices[i].co for i in tri.vertices), mathutils.Vector()) / 3
                low, high = (top+.02, top+.14) if DECOR == "town" else (top-.04, top+.16)
                if not low < centre.z < high: continue
                distance = min(math.hypot(centre.x - lamp["x"], centre.y + lamp["z"]) for lamp in layout["lamps"])
                coords = sum((uv[i].uv for i in tri.loops), mathutils.Vector((0, 0))) / 3
                sample = {"uv": [float(coords.x), float(coords.y)], "position": [float(centre.x), float(centre.z), float(-centre.y)], "distance": distance}
                near_limit, far_limit = (.15, .30) if DECOR == "town" else (.06, .18)
                if distance < near_limit: near.append(sample)
                elif distance > far_limit: far.append(sample)
        limited = lambda points: points[::max(1, len(points) // 256)]
        night_manifest = {"version": 1, "width": SIZE, "height": SIZE, "near": limited(near), "far": limited(far), "textureSha256": hashlib.sha256(night_path.read_bytes()).hexdigest()}
        print(f"Night atlas: {night_path.stat().st_size} bytes; wall samples near/far: {len(near)}/{len(far)}", flush=True)
        for obj in emitters: bpy.data.objects.remove(obj, do_unlink=True)
        for bsdf, rgb, strength in windows:
            bsdf.inputs["Emission Color"].default_value = rgb; bsdf.inputs["Emission Strength"].default_value = strength
        for obj, energy in energies: obj.data.energy = energy
        background.inputs["Color"].default_value = previous_color

# --- Irradiance probes -----------------------------------------------------------------------
def sh9(x, y, z):
    """Real L2 spherical harmonics, app axes (y up)."""
    return np.stack([np.full_like(x, .282095), .488603 * y, .488603 * z, .488603 * x, 1.092548 * x * y,
                     1.092548 * y * z, .315392 * (3 * z * z - 1), 1.092548 * x * z, .546274 * (x * x - y * y)])

def bake_probes():
    started = time.time()
    background.inputs["Strength"].default_value = SKY; sun.data.energy = SUN
    camera_data = bpy.data.cameras.new("Probe"); camera_data.type = "PANO"
    camera_data.panorama_type = "EQUIRECTANGULAR"
    camera_data.clip_start, camera_data.clip_end = .001, 100  # probes sit 3-5 cm above the sugar
    camera = bpy.data.objects.new("Probe", camera_data); scene.collection.objects.link(camera); scene.camera = camera
    camera.rotation_euler = (math.pi / 2, 0, 0)  # level horizon, centre of the image looking along +Y
    scene.render.resolution_x, scene.render.resolution_y = PROBE_RES; scene.render.resolution_percentage = 100
    scene.cycles.samples = PROBE_SAMPLES; scene.render.film_transparent = False
    scene.view_settings.view_transform = "Standard"; scene.view_settings.look = "None"
    settings = scene.render.image_settings; settings.file_format = "OPEN_EXR"; settings.color_depth = "32"
    w, h = PROBE_RES
    # Pixel directions: row 0 is the bottom of the image; u runs from behind (left) through +Y to behind again.
    u = (np.arange(w) + .5) / w; v = (np.arange(h) + .5) / h
    azimuth = (u - .5) * 2 * math.pi; elevation = (v - .5) * math.pi
    A, E = np.meshgrid(azimuth, elevation)
    bx, by, bz = np.cos(E) * np.sin(A), np.cos(E) * np.cos(A), np.sin(E)
    if MIRRORED: bx = -bx
    basis = sh9(bx, bz, -by)  # Blender (x, y, z) -> app (x, z, -y)
    solid = (2 * math.pi / w) * (math.pi / h) * np.cos(E)
    tmp = Path(tempfile.mkdtemp())

    def capture(location):
        camera.location = location
        scene.render.filepath = str(tmp / "probe.exr")
        bpy.ops.render.render(write_still=True)
        image = bpy.data.images.load(str(tmp / "probe.exr"), check_existing=False)
        pixels = np.empty(w * h * 4, np.float32); image.pixels.foreach_get(pixels)
        bpy.data.images.remove(image)
        return pixels.reshape(h, w, 4)[..., :3]

    def project(radiance):
        return [[float(np.sum(radiance[..., c] * basis[k] * solid)) for c in range(3)] for k in range(9)]

    depsgraph = bpy.context.evaluated_depsgraph_get()
    def cast(origin, direction):
        """First hit that is not a cotton-candy crown (seen through) nor a bake helper."""
        origin = mathutils.Vector(origin); direction = mathutils.Vector(direction)
        for _ in range(64):
            hit, location, normal, _i, obj, _m = scene.ray_cast(depsgraph, origin, direction)
            if not hit: return None
            if "Cotton" not in obj.name and not obj.name.startswith("Bake"): return location, normal
            origin = location + direction * 1e-4
        return None

    def placement(x, y):
        found = cast((x, y, 2), (0, 0, -1))
        height = max(base["top"] + .045, (found[0].z if found else 0) + .035)
        # Inside a volume, the ray upwards meets a face from behind: climb out above it.
        for _ in range(8):
            above = cast((x, y, height), (0, 0, 1))
            if not above or above[1].z < 0: return height
            height = above[0].z + .035
        return height

    base = layout["base"]; nx, nz = PROBE_GRID
    probes = []
    for j in range(nz):
        for i in range(nx):
            x = -base["hx"] + (i + .5) * 2 * base["hx"] / nx; z = -base["hz"] + (j + .5) * 2 * base["hz"] / nz
            height = placement(x, -z)
            probes.append({"x": round(x, 4), "y": round(height, 4), "z": round(z, 4), "sh": project(capture((x, -z, height)))})
    reference = project(capture((0, 0, 1.2)))
    # A probe walled in by the model (no jelly can stand there) borrows its valid neighbours' light.
    total = lambda sh: sum(sh[0])
    valid = [total(p["sh"]) > .15 * total(reference) for p in probes]
    for index, probe in enumerate(probes):
        if valid[index]: continue
        i, j = index % nx, index // nx
        near = [probes[b * nx + a]["sh"] for a in range(i - 1, i + 2) for b in range(j - 1, j + 2)
                if 0 <= a < nx and 0 <= b < nz and valid[b * nx + a]]
        probe["sh"] = [[sum(sh[k][c] for sh in near) / len(near) for c in range(3)] for k in range(9)]
        print(f"Probe {i},{j} walled in: averaged from {len(near)} neighbours", flush=True)
    data = {"version": 1, "grid": {"nx": nx, "nz": nz, "x0": -base["hx"], "x1": base["hx"], "z0": -base["hz"], "z1": base["hz"]},
            "basis": "real L2, app axes (y up), radiance", "reference": reference, "probes": probes}
    path = ROOT / "src" / "assets" / "town-probes.json"
    path.write_text(json.dumps(data, separators=(",", ":")) + "\n")
    print(f"Probes: {len(probes)} in {time.time() - started:.0f} s, {path.stat().st_size} bytes", flush=True)
    bpy.data.objects.remove(camera, do_unlink=True)

def check_orientation():
    """A red emitter on Blender +X must land where the probe mapping says (u = .75), else the mapping is mirrored."""
    global MIRRORED
    MIRRORED = False
    bpy.ops.mesh.primitive_uv_sphere_add(radius=.6, location=(4, 0, 1)); marker = bpy.context.object
    mat = bpy.data.materials.new("Marker"); mat.use_nodes = True
    emission = mat.node_tree.nodes.new("ShaderNodeEmission"); emission.inputs["Color"].default_value = (1, 0, 0, 1)
    emission.inputs["Strength"].default_value = 50
    out = next(node for node in mat.node_tree.nodes if node.type == "OUTPUT_MATERIAL")
    mat.node_tree.links.new(emission.outputs[0], out.inputs[0]); marker.data.materials.append(mat)
    camera_data = bpy.data.cameras.new("Check"); camera_data.type = "PANO"; camera_data.panorama_type = "EQUIRECTANGULAR"
    camera = bpy.data.objects.new("Check", camera_data); scene.collection.objects.link(camera); scene.camera = camera
    camera.rotation_euler = (math.pi / 2, 0, 0); camera.location = (0, 0, 1)
    scene.render.resolution_x, scene.render.resolution_y = PROBE_RES; scene.render.resolution_percentage = 100
    scene.cycles.samples = 4
    settings = scene.render.image_settings; settings.file_format = "OPEN_EXR"; settings.color_depth = "32"
    tmp = Path(tempfile.mkdtemp()); scene.render.filepath = str(tmp / "check.exr")
    bpy.ops.render.render(write_still=True)
    image = bpy.data.images.load(str(tmp / "check.exr")); w, h = PROBE_RES
    pixels = np.empty(w * h * 4, np.float32); image.pixels.foreach_get(pixels); pixels = pixels.reshape(h, w, 4)
    redness = pixels[..., 0] - pixels[..., 1]
    row, column = np.unravel_index(np.argmax(redness), redness.shape)
    u = (column + .5) / w
    MIRRORED = abs(u - .25) < abs(u - .75)
    print(f"Orientation check: marker at u={u:.2f}, row {row} of {h}; mirrored={MIRRORED}", flush=True)
    for thing in (marker, camera): bpy.data.objects.remove(thing, do_unlink=True)

if not PROBES_ONLY: bake_lightmap()
if DECOR == "town":
    check_orientation()
    bake_probes()

if not PROBES_ONLY:
    # --- Export the town with its lightmap UVs; drop the helpers and bake nodes -----------------
    for obj in helpers + [sun]:
        bpy.data.objects.remove(obj, do_unlink=True)
    for obj in meshes:
        for mat in obj.data.materials:
            for name in ("Lightmap target", "Lightmap uv"):
                node = mat.node_tree.nodes.get(name)
                if node: mat.node_tree.nodes.remove(node)
        obj.data.uv_layers.active = obj.data.uv_layers[0]
    bpy.ops.export_scene.gltf(filepath=str(ROOT / "src" / "assets" / f"{DECOR}.glb"), export_format="GLB", export_yup=True,
                              export_extras=True, export_cameras=False, export_lights=False, export_animations=False, export_texcoords=True,
                              export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=6,
                              export_draco_position_quantization=14, export_draco_normal_quantization=10,
                              export_draco_texcoord_quantization=14)
    print(f"{DECOR} exported with lightmap UVs")
    if night_manifest:
        night_manifest["modelSha256"] = hashlib.sha256((ROOT / "src" / "assets" / f"{DECOR}.glb").read_bytes()).hexdigest()
        (ROOT / "src" / "assets" / f"{DECOR}-night-samples.json").write_text(json.dumps(night_manifest, separators=(",", ":")) + "\n")
