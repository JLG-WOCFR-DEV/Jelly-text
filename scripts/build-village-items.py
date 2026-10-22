"""Editable candy furniture, runtime Draco library and CPU-rendered 256px portraits.
Run with Blender --background --factory-startup --python-exit-code 1 --python this file.
All dimensions use candy_kit's application Y-up metres. No baked town light is changed.
"""
import sys, math, json
from pathlib import Path
ROOT=Path(__file__).resolve().parent.parent
sys.path.insert(0,str(ROOT/'scripts'))
import bpy
from mathutils import Vector
from candy_kit import clear_scene,Palette,soft_box,cylinder,sphere,tube,arch,point
clear_scene();p=Palette();roots=[]
def box(name,c,s,mat):return soft_box(name,c,s,mat,radius=.002)
def ball(name,c,s,mat):return sphere(name,c,s,mat)
def stem(x,z,h=.065):return cylinder('Chocolate stem',x,0,z,.005,h,p.chocolate,16)
ids=['bench','lamp','fence','flower','parasol','sign','jar','arch','fountain','bridge','stool','hut','bear','garland','rug','photo']
for index,id in enumerate(ids):
 before=set(bpy.context.scene.objects)
 if id=='bench':
  box('Marshmallow seat',(0,.041,0),(.07,.016,.055),p.cream_light)
  for x in [-.024,.024]:
   for z in [-.018,.018]:box('Chocolate foot',(x,.017,z),(.012,.034,.012),p.chocolate)
  box('Pink cushion',(0,.051,0),(.065,.004,.05),p.fondant)
 elif id=='lamp':
  stem(0,0,.075);ball('Lollipop',(0,.079,0),(.021,.021,.006),p.fondant)
  tube('Icing spiral',[(.016*(1-i/32)*math.cos(i*.65),.079+.016*(1-i/32)*math.sin(i*.65),.007) for i in range(32)],.002,p.cream_light)
 elif id=='fence':
  for x in [-.027,0,.027]:stem(x,0,.05)
  for y in [.018,.038]:box('Licorice rail',(0,y,0),(.072,.006,.009),p.licorice)
 elif id=='flower':
  stem(0,0,.033)
  for i in range(5):a=i*math.tau/5;ball('Candy petal',(.008*math.cos(a),.035+.008*math.sin(a),0),(.007,.007,.004),p.fondant)
  ball('Sugar heart',(0,.035,.004),(.005,.005,.004),p.cream)
 elif id=='parasol':
  stem(0,0,.072)
  for i in range(8):a=i*math.tau/8;tube('Wafer rib',[(0,.085,0),(.027*math.cos(a),.074,.027*math.sin(a))],.002,p.chocolate)
  ball('Wafer canopy',(0,.075,0),(.03,.01,.03),p.pastry)
 elif id=='sign':
  stem(0,0,.057);box('Chocolate sign',(0,.063,0),(.035,.024,.009),p.chocolate)
  tube('Icing arrow',[(-.012,.063,.005),(.012,.063,.005),(.005,.069,.005)],.0015,p.cream_light)
 elif id=='jar':
  cylinder('Sugar jar',0,0,0,.016,.047,p.cream_light,24);cylinder('Pink lid',0,.046,0,.018,.005,p.fondant,24)
  for i in range(5):ball('Dragee',(.009*math.sin(i*2),.013+i*.006,.015),(.005,.003,.003),p.caramel if i%2 else p.fondant)
 elif id=='arch':
  for x in [-.027,.027]:box('Berlingot pillar',(x,.025,0),(.014,.05,.018),p.fondant)
  tube('Candy arch',[(-.027*math.cos(i*math.pi/12),.045+.018*math.sin(i*math.pi/12),0) for i in range(13)],.008,p.cream_light)
 elif id=='fountain':
  cylinder('Chocolate basin',0,0,0,.045,.016,p.chocolate,32);cylinder('Pink syrup',0,.016,0,.037,.003,p.fondant,32);stem(0,0,.048);ball('Caramel pearl',(0,.055,0),(.012,.012,.012),p.caramel)
 elif id=='bridge':
  for i in range(7):box('Biscuit plank',(-.03+i*.01,.012,0),(.009,.022,.058),p.pastry)
  for z in [-.028,.028]:tube('Icing handrail',[(-.032,.033,z),(0,.047,z),(.032,.033,z)],.003,p.cream_light)
 elif id=='stool':
  cylinder('Macaron foot',0,0,0,.019,.034,p.caramel,24);ball('Macaron shell',(0,.037,0),(.025,.01,.025),p.fondant);cylinder('Cream filling',0,.034,0,.024,.005,p.cream_light,24)
 elif id=='hut':
  box('Gingerbread walls',(0,.025,0),(.068,.05,.068),p.pastry);arch('Chocolate door',0,0,.035,.018,.033,.004,p.chocolate)
  for x in [-.022,.022]:box('Roof biscuit',(x,.057,0),(.05,.009,.08),p.chocolate)
  tube('Icing ridge',[(-.043,.06,0),(0,.077,0),(.043,.06,0)],.004,p.cream_light)
 elif id=='bear':
  ball('Caramel body',(0,.025,0),(.024,.029,.02),p.caramel);ball('Caramel head',(0,.058,0),(.024,.021,.018),p.caramel)
  for x in [-.018,.018]:ball('Ear',(x,.075,0),(.01,.01,.008),p.caramel);ball('Paw',(x,.013,.012),(.012,.01,.014),p.caramel);ball('Eye',(x*.5,.062,.017),(.002,.002,.002),p.chocolate)
  ball('Muzzle',(0,.052,.017),(.009,.006,.006),p.cream)
 elif id=='garland':
  for x in [-.032,.032]:stem(x,0,.06)
  tube('Licorice cord',[(-.032,.06,0),(0,.047,0),(.032,.06,0)],.0018,p.licorice)
  for i in range(5):ball('Wrapped candy',(-.024+i*.012,.048+abs(i-2)*.003,0),(.005,.004,.004),p.fondant if i%2 else p.cream)
 elif id=='rug':
  for i in range(7):a=i*math.tau/7;ball('Cotton tuft',(.01*math.cos(a),.004,.01*math.sin(a)),(.007,.004,.007),p.cotton)
 elif id=='photo':
  box('Chocolate frame',(0,.023,0),(.032,.043,.005),p.chocolate);box('Ivory portrait',(0,.023,.003),(.026,.036,.002),p.cream_light);ball('Friend portrait',(0,.024,.005),(.009,.011,.002),p.fondant);box('Frame foot',(0,.002,-.005),(.025,.004,.015),p.chocolate)
 objects=list(set(bpy.context.scene.objects)-before)
 root=bpy.data.objects.new('village_'+id,None);bpy.context.scene.collection.objects.link(root);root['villageItem']=id
 for o in objects:o.parent=root
 roots.append(root)

# Studio shared by every portrait, rendered on CPU even when Metal is available.
scene=bpy.context.scene;scene.render.engine='CYCLES';scene.cycles.device='CPU';scene.cycles.samples=16
scene.render.threads_mode='FIXED';scene.render.threads=4;scene.render.resolution_x=256;scene.render.resolution_y=256;scene.render.resolution_percentage=100
scene.world.color=(.65,.61,.55);scene.render.image_settings.file_format='PNG';scene.render.film_transparent=True
bpy.ops.object.light_add(type='AREA',location=point(.12,.2,.15));light=bpy.context.object;light.data.energy=15;light.data.shape='DISK';light.data.size=.24
bpy.ops.object.camera_add(location=point(.14,.13,.19));camera=bpy.context.object;scene.camera=camera;camera.data.type='ORTHO';camera.data.ortho_scale=.14
target=Vector(point(0,.04,0));camera.rotation_euler=(target-camera.location).to_track_quat('-Z','Y').to_euler()
preview=ROOT/'src/assets/village-previews';preview.mkdir(parents=True,exist_ok=True)
for root in roots:
 for other in roots:
  for child in other.children:child.hide_render=other!=root
 scene.render.filepath=str(preview/(root['villageItem']+'.png'));bpy.ops.render.render(write_still=True)
for i,root in enumerate(roots):
 for child in root.children:child.hide_render=False
 root.location=point((i%4)*.15,0,(i//4)*.15)
(ROOT/'assets/village').mkdir(parents=True,exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'assets/village/village-items.blend'),compress=True)
for root in roots:root.location=(0,0,0)
bpy.ops.object.select_all(action='DESELECT')
for root in roots:
 root.select_set(True)
 for child in root.children:child.select_set(True)
target=ROOT/'src/assets/village-items.glb'
bpy.ops.export_scene.gltf(filepath=str(target),export_format='GLB',use_selection=True,export_yup=True,export_extras=True,export_cameras=False,export_lights=False,export_animations=False,export_draco_mesh_compression_enable=True,export_draco_mesh_compression_level=6)
assert target.stat().st_size<=700*1024,target.stat().st_size
print(json.dumps({'items':len(roots),'glbBytes':target.stat().st_size,'previewBytes':sum(f.stat().st_size for f in preview.glob('*.png'))}),flush=True)
