from pathlib import Path
import bpy, bmesh, json
root=Path(__file__).resolve().parents[1]
bpy.ops.wm.open_mainfile(filepath=str(root/'assets/town/town-da-v2.blend'))
collection=bpy.data.collections['CB_GENERATED']
assert collection.get('generator')=='jelly-town-art-v2'
objects=list(collection.all_objects)
counts={prefix:sum(o.name.startswith(prefix) for o in objects) for prefix in ['CB_FONT_Nounours','CB_FONT_WaterJet_','CB_LAMP_Disc','CB_GARLAND_Sweet_','CB_GARLAND_Post_']}
assert list(counts.values())==[1,4,4,5,2],counts
bear=next(o for o in objects if o.name=='CB_FONT_Nounours')
bm=bmesh.new();bm.from_mesh(bear.data)
assert all(e.is_manifold for e in bm.edges),'The gummy bear must be one closed surface'
bm.free()
positions=[bear.matrix_world@v.co for v in bear.data.vertices]
layout=json.loads((root/'assets/town/da-layout.json').read_text())['fountain']
base=layout['ground']+layout['pedestalHeight']
assert abs(min(v.z for v in positions)-base)<.002,'Paws must sit on the plate'
assert abs(max(v.z for v in positions)-(base+layout['bearHeight']))<.004,'Bear height matches the physical obstacle'
print(json.dumps({'opened':True,'components':counts,'closedBear':True,'objects':len(objects)}))
