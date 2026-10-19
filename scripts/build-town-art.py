"""DA v2: additive, editable Blender assets. Never overwrites town.blend or its baked GLB."""
from pathlib import Path
import sys, json, math
import bpy, bmesh
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
from candy_kit import point, material as create_material, sphere, cylinder, tube, striped_post

L = json.loads((ROOT / 'assets/town/da-layout.json').read_text())
F, G, LP = L['fountain'], L['garland'], L['lollipop']
print('Blender', bpy.app.version_string, flush=True)
output = ROOT / 'assets/town/town-da-v2.blend'
original = ROOT / 'assets/town/town.blend'
if output.exists():bpy.ops.wm.open_mainfile(filepath=str(output))
else:bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0
generated = bpy.data.collections.get('CB_GENERATED')
legacy_base = bpy.data.collections.get('CB_EXISTING_TOWN') is None
if output.exists():assert generated and generated.get('generator')=='jelly-town-art-v2','Unowned output project'
if generated:
    assert generated.get('generator') == 'jelly-town-art-v2', 'Refusing to replace an unowned collection'
    geometries={obj.data for obj in generated.all_objects if obj.type=='MESH'}
    mats={m for data in geometries for m in data.materials}
    for obj in list(generated.all_objects):bpy.data.objects.remove(obj, do_unlink=True)
    for data in geometries:
        if data.users==0:bpy.data.meshes.remove(data)
    for mat in mats:
        if mat.users==0:bpy.data.materials.remove(mat)
    bpy.data.collections.remove(generated)
# Refresh only our copy of the base; manual objects and shared data survive regeneration.
with bpy.data.libraries.load(str(original),link=False) as (source,target):base_names=set(source.objects)
for obj in list(bpy.context.scene.objects):
    if obj.get('jelly_da_base') or (legacy_base and obj.name in base_names and obj.type=='MESH'):
        data=obj.data;bpy.data.objects.remove(obj,do_unlink=True)
        if data.users==0:bpy.data.meshes.remove(data)
base_collection=bpy.data.collections.get('CB_EXISTING_TOWN')
if base_collection:assert base_collection.get('generator')=='jelly-town-art-v2','Unowned base collection'
else:
    base_collection=bpy.data.collections.new('CB_EXISTING_TOWN');base_collection['generator']='jelly-town-art-v2'
    bpy.context.scene.collection.children.link(base_collection)
with bpy.data.libraries.load(str(original),link=False) as (source,target):target.objects=source.objects
base=[]
for obj in target.objects:
    base_collection.objects.link(obj);obj['jelly_da_base']=True;base.append(obj)
preserved=list(bpy.context.scene.objects)
generated = bpy.data.collections.new('CB_GENERATED')
generated['generator'] = 'jelly-town-art-v2'
bpy.context.scene.collection.children.link(generated)

def material(name,*args,**kwargs):
    mat=create_material(name,*args,**kwargs);mat['da_role']=name;return mat

white = material('DA white icing', '#FFFDF7', .38, coat=.35)
red = material('DA barley red', '#E45868', .29, coat=.45)
pink = material('DA pink spiral', '#EE75B4', .24, coat=.7)
licorice = material('DA licorice cable', '#30212C', .32, coat=.25)
gold = material('DA gummy bear', '#F6D85B', .16, coat=.75, emission=.18)
gold.node_tree.nodes.get('Principled BSDF').inputs['Transmission Weight'].default_value = .38
gold.node_tree.nodes.get('Principled BSDF').inputs['IOR'].default_value = 1.42
face = material('DA bear face honey', '#B87818', .25, coat=.45)
lamp_mint = material('DA light lollipop mint', '#F6D85B', .24, coat=.7)
lamp_pink = material('DA light lollipop pink', '#F6D85B', .24, coat=.7)
sweet_mint = material('DA light sweet mint', '#F6D85B', .25, coat=.65)
sweet_pink = material('DA light sweet pink', '#F591C5', .25, coat=.65)
water = material('DA fountain syrup', '#EB8DB9', .12, coat=.8)
water.node_tree.nodes.get('Principled BSDF').inputs['Transmission Weight'].default_value = .15

def adopt(obj):
    for collection in list(obj.users_collection): collection.objects.unlink(obj)
    generated.objects.link(obj)
    return obj

def ball(name, x, y, z, rx, ry, rz, mat, segments=32, rings=20):
    return adopt(sphere(name, (x,y,z), (rx,ry,rz), mat, segments=segments, rings=rings))

def vertical(name, x, bottom, z, radius, height, mat, vertices=48):
    return adopt(cylinder(name,x,bottom,z,radius,height,mat,vertices=vertices))

def line(name, coords, radius, mat):
    return adopt(tube(name,coords,radius,mat))

def replaced(x,y,z):
    if y < F['ground']-.0005: return False
    if y <= F['ground']+.041 and math.hypot(x-F['x'],z-F['z'])<.036: return True
    if any(y <= F['ground']+l['height']+l['globe']*2+.006 and math.hypot(x-l['x'],z-l['z'])<.013 for l in L['lamps']): return True
    return any(y<=F['ground']+.061 and math.hypot(x-p[0],z-p[1])<.012 for p in L['posts'])

# The editable project includes a copy of the existing town with only replaced parts removed.
# The runtime applies the identical local mask to its original GLB; its atlas stays untouched.
for obj in base:
    if obj.type != 'MESH': continue
    bm=bmesh.new(); bm.from_mesh(obj.data)
    remove=[]
    for f in bm.faces:
        world=[obj.matrix_world @ v.co for v in f.verts]
        if all(replaced(v.x,v.z,-v.y) for v in world): remove.append(f)
    bmesh.ops.delete(bm,geom=remove,context='FACES')
    bm.to_mesh(obj.data);bm.free();obj.data.update()

# White turned pedestal: broad foot, tapered column and a genuinely thick plate.
x,z,ground=F['x'],F['z'],F['ground']; top=ground+F['pedestalHeight']
profile=[(0,ground),(.027,ground),(.030,ground+.003),(.029,ground+.006),(.021,ground+.008),
         (.017,ground+.012),(.014,ground+.026),(.016,top-.018),(.023,top-.011),
         (F['plateRadius']-.004,top-.009),(F['plateRadius'],top-.006),(F['plateRadius'],top-.002),
         (F['plateRadius']-.003,top),(0,top)]
verts=[]; faces=[]; n=64
for radius,y in profile:
    verts.extend(point(x+radius*math.cos(i*math.tau/n),y,z+radius*math.sin(i*math.tau/n)) for i in range(n))
for row in range(len(profile)-1):
    for i in range(n):
        j=(i+1)%n;faces.append((row*n+i,row*n+j,(row+1)*n+j,(row+1)*n+i))
mesh=bpy.data.meshes.new('White pedestal');mesh.from_pydata(verts,[],faces);mesh.update()
bm=bmesh.new();bm.from_mesh(mesh);bmesh.ops.remove_doubles(bm,verts=bm.verts[:],dist=1e-7)
bmesh.ops.dissolve_degenerate(bm,edges=bm.edges[:],dist=1e-7)
bmesh.ops.recalc_face_normals(bm,faces=bm.faces[:]);bm.to_mesh(mesh);bm.free()
obj=bpy.data.objects.new('CB_FONT_WhitePedestal',mesh);generated.objects.link(obj);obj.data.materials.append(white)
for p in mesh.polygons:p.use_smooth=True

# One closed gummy body, including paws, arms, rounded ears and a projecting muzzle.
parts=[]
for name,dx,dy,dz,rx,ry,rz in [
 ('Body',0,.036,0,.024,.031,.017),('Head',0,.076,0,.027,.026,.021),
 ('EarL',-.021,.099,0,.010,.010,.009),('EarR',.021,.099,0,.010,.010,.009),
 ('Muzzle',0,.069,.019,.012,.009,.009),('FootL',-.015,.012,.009,.014,.012,.017),
 ('FootR',.015,.012,.009,.014,.012,.017),('ArmL',-.024,.042,.002,.010,.019,.011),
 ('ArmR',.024,.042,.002,.010,.019,.011)]:
    parts.append(ball('CB_FONT_'+name,x+dx,top+dy,z+dz,rx,ry,rz,gold))
bpy.ops.object.select_all(action='DESELECT')
for p in parts:p.select_set(True)
bpy.context.view_layer.objects.active=parts[0];bpy.ops.object.join();bear=bpy.context.object;bear.name='CB_FONT_Nounours'
bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
remesh=bear.modifiers.new('Closed gummy union','REMESH');remesh.mode='VOXEL';remesh.voxel_size=.0011;remesh.use_smooth_shade=True
bpy.ops.object.modifier_apply(modifier=remesh.name)
smooth=bear.modifiers.new('Soft candy seams','SMOOTH');smooth.factor=1.1;smooth.iterations=3;bpy.ops.object.modifier_apply(modifier=smooth.name)
decimate=bear.modifiers.new('Runtime surface budget','DECIMATE');decimate.ratio=.48;bpy.ops.object.modifier_apply(modifier=decimate.name)
for p in bear.data.polygons:p.use_smooth=True
for side in (-1,1):ball('CB_FONT_Eye',x+side*.0105,top+.078,z+.0205,.0024,.0028,.0016,face,20,12)
ball('CB_FONT_Nose',x,top+.071,z+.027,.0033,.0023,.0017,face,20,12)
line('CB_FONT_Smile',[(x-.0045,top+.064,z+.026),(x,top+.062,z+.028),(x+.0045,top+.064,z+.026)],.0008,face)
for jet in range(F['jets']):
    angle=jet*math.tau/F['jets'];coords=[]
    for k in range(17):
        t=k/16;radius=F['plateRadius']+(.074-F['plateRadius'])*t
        coords.append((x+math.cos(angle)*radius,top-.003-(top-.003-(ground+.016))*t*t,z+math.sin(angle)*radius))
    line(f'CB_FONT_WaterJet_{jet+1}',coords,.0021,water)

# Four striped, thick lollipops. The spiral is on the front; the reverse stays smooth.
class Cane:pass
cane=Cane();cane.cane_red=red;cane.cane_white=white
for i,l in enumerate(L['lamps']):
    before=set(bpy.context.scene.objects)
    cy=ground+l['height']+l['globe'];radius=LP['radius'];depth=LP['depth']
    striped_post(cane,'CB_LAMP_StripedStem',l['x'],l['z'],ground,LP['poleRadius'],cy-radius-ground,.0,pitch=.028)
    for o in set(bpy.context.scene.objects)-before:adopt(o)
    vertical('CB_LAMP_Foot',l['x'],ground,l['z'],.010,.005,white,32)
    ball('CB_LAMP_Collar',l['x'],cy-radius+.002,l['z'],.006,.004,.006,white,24,12)
    bpy.ops.mesh.primitive_cylinder_add(vertices=64,radius=radius,depth=depth,location=point(l['x'],cy,l['z']),rotation=(math.pi/2,0,0))
    disc=adopt(bpy.context.object);disc.name='CB_LAMP_Disc';disc.data.materials.append(lamp_mint if i%2==0 else lamp_pink)
    bevel=disc.modifiers.new('Candy rounded rim','BEVEL');bevel.width=.0018;bevel.segments=3;bpy.ops.object.modifier_apply(modifier=bevel.name)
    for p in disc.data.polygons:p.use_smooth=True
    coords=[]
    for k in range(110):
        t=k/109;a=t*LP['spiralTurns']*math.tau;r=.001+(radius-.004)*t
        coords.append((l['x']+r*math.cos(a),cy+r*math.sin(a),l['z']+depth/2+.0006))
    line('CB_LAMP_PinkSpiral',coords,.0015,pink)

# One complete five-sweet garland, anchored on two tall candy canes at the square entrance.
a,b=L['posts'];height=G['height']
for i,p in enumerate((a,b)):
    before=set(bpy.context.scene.objects)
    striped_post(cane,f'CB_GARLAND_Post_{i+1}',p[0],p[1],ground,.005,height,.007,pitch=.032)
    for o in set(bpy.context.scene.objects)-before:adopt(o)
    vertical('CB_GARLAND_Foot',p[0],ground,p[1],.011,.006,white,32)
coords=[]
for k in range(65):
    t=k/64;coords.append((a[0]+(b[0]-a[0])*t,ground+height-4*G['sag']*t*(1-t),a[1]+(b[1]-a[1])*t))
line('CB_GARLAND_Cable',coords,.0016,licorice)
for i,(cx,cy,cz) in enumerate(L['candies']):
    line(f'CB_GARLAND_Hook_{i+1}',[(cx,cy+G['hook'],cz),(cx,cy+.006,cz)],.0014,white)
    ball(f'CB_GARLAND_Sweet_{i+1}',cx,cy,cz,.011,.008,.007,sweet_mint if i%2==0 else sweet_pink,32,16)
    for side in (-1,1):
        # Fanned wrappers: a real crimped ribbon, rather than another candy sphere.
        verts=[];faces=[]
        for row in range(3):
            t=row/2;dx=side*(.011+t*.009);w=.002+t*.006
            for k in range(9):
                q=(k/8-.5)*2;verts.append(point(cx+dx,cy+q*w,cz+math.cos(k*math.pi)*.0015*(.3+t)))
        for row in range(2):
            for k in range(8):v=row*9+k;faces.append((v,v+1,v+10,v+9))
        mesh=bpy.data.meshes.new('Pleated candy wrapper');mesh.from_pydata(verts,[],faces);mesh.update()
        wrapper=bpy.data.objects.new(f'CB_GARLAND_Wrapper_{i+1}',mesh);generated.objects.link(wrapper);mesh.materials.append(white)
        solid=wrapper.modifiers.new('Wrapper thickness','SOLIDIFY');solid.thickness=.0008;bpy.context.view_layer.objects.active=wrapper;bpy.ops.object.modifier_apply(modifier=solid.name)

generated['reference_pack']='ville_bonbons_codex_DA_v2';generated['runtime_axes']='Y-up; Blender point(x,y,z) = (x,-z,y)'
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT / 'assets/town/town-da-v2.blend'),compress=True)

# Stage and batch only this generator's meshes by material; leave editable components in the saved .blend.
staged=[]
for source in list(generated.all_objects):
    if source.type!='MESH':continue
    copy=source.copy();copy.data=source.data.copy();bpy.context.scene.collection.objects.link(copy);staged.append(copy)
# Multi-material striped stems are split before material batching.
for obj in list(staged):
    if len(obj.data.materials)<=1:continue
    bpy.ops.object.select_all(action='DESELECT');obj.select_set(True);bpy.context.view_layer.objects.active=obj
    bpy.ops.mesh.separate(type='MATERIAL')
staged=[o for o in bpy.context.scene.objects if o not in preserved and o.name not in generated.objects and o.type=='MESH']
for obj in staged:
    used={p.material_index for p in obj.data.polygons}
    assert len(used)==1,(obj.name,used)
    mat=obj.data.materials[next(iter(used))]
    obj.data.materials.clear();obj.data.materials.append(mat)
    for p in obj.data.polygons:p.material_index=0
batched=[]
groups={}
for obj in staged:
    if obj.data.materials:groups.setdefault(obj.data.materials[0],[]).append(obj)
for mat,objects in groups.items():
    bpy.ops.object.select_all(action='DESELECT')
    for obj in objects:obj.select_set(True)
    bpy.context.view_layer.objects.active=objects[0]
    if len(objects)>1:bpy.ops.object.join()
    obj=bpy.context.object;obj.name=mat.name;batched.append(obj)
triangles=sum(sum(len(p.vertices)-2 for p in o.data.polygons) for o in batched)
if triangles>40000:
    ratio=38000/triangles
    for obj in batched:
        bpy.context.view_layer.objects.active=obj
        mod=obj.modifiers.new('Bounded runtime simplification','DECIMATE');mod.ratio=ratio
        bpy.ops.object.modifier_apply(modifier=mod.name)
    triangles=sum(sum(len(p.vertices)-2 for p in o.data.polygons) for o in batched)
assert len(batched)<=12 and triangles<=40000,(len(batched),triangles)
bpy.ops.object.select_all(action='DESELECT')
for obj in batched:obj.select_set(True)
bpy.ops.export_scene.gltf(filepath=str(ROOT/'src/assets/town-details.glb'),export_format='GLB',use_selection=True,
  export_yup=True,export_extras=True,export_cameras=False,export_lights=False,export_animations=False,
  export_draco_mesh_compression_enable=True,export_draco_mesh_compression_level=6)
print(json.dumps({'meshes':len(batched),'triangles':triangles,'candies':G['candyCount'],'lamps':len(L['lamps']),'jets':F['jets']}),flush=True)
